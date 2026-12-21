// PhysProof Live — Strictly Lazy 5-Lens, 3-Shard #lab v2 Cockpit (ppl-lab-v2)
// Zero cold-boot bytes on / · 3-shard lazy fetch (/lab-v2.json, /lab-campaigns.json, /lab-omnibus.json) · Zero inline styles · Zero innerHTML · Strict CSP.
const SVG_NS = 'http://www.w3.org/2000/svg';
const ASSET_V = (() => {
  try {
    return new URL(import.meta.url).searchParams.get('v') || '';
  } catch {
    return '';
  }
})();
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);

export const ENGINE_ATTEST_PUBKEY_PREFIX = 'cb554d2ca0ddd333';

export const V2_LENSES = Object.freeze([
  Object.freeze({ id: 'campaigns', num: 'LENS 1', label: 'Campaigns E4/E3.5', shard: '/lab-campaigns.json', budget: '<=25 KiB gz', tipKey: 'lab.v2.lens_campaigns' }),
  Object.freeze({ id: 'bridges', num: 'LENS 2', label: '4 Measure Bridges', shard: '/lab-v2.json', budget: '<=36 KiB gz', tipKey: 'lab.v2.lens_bridges' }),
  Object.freeze({ id: 'omnibus', num: 'LENS 3', label: 'Omnibus Ledger', shard: '/lab-omnibus.json', budget: '<=65 KiB gz (lazy)', tipKey: 'lab.v2.lens_omnibus' }),
  Object.freeze({ id: 'micro_labs', num: 'LENS 4', label: 'Foundational Micro-Labs', shard: 'Labs 1-7 + #lab/pi', budget: '0 B extra', tipKey: 'lab.v2.lens_microlabs' }),
  Object.freeze({ id: 'telemetry', num: 'LENS 5', label: 'Expedition & GPU Telemetry', shard: '/lab-quest.json', budget: 'room=lab WS', tipKey: 'lab.v2.lens_telemetry' }),
]);

function ensureLabV2Css() {
  if (typeof document === 'undefined' || document.getElementById('lab-v2-css-link')) return;
  const link = document.createElement('link');
  link.id = 'lab-v2-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/lab_v2.css');
  document.head.appendChild(link);
}

function domEl(tag, cls = '', text = null) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== null && text !== undefined) node.textContent = String(text);
  return node;
}

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== null && v !== undefined) node.setAttribute(k, String(v));
  }
  return node;
}

const tip = (el, key) => { if (el && key) el.dataset.tipKey = key; return el; };
const leanMod = (el, mod, decl = '') => {
  if (el && mod) el.dataset.leanMod = mod;
  if (el && decl) el.dataset.leanDecl = decl;
  return el;
};

export function etierV2Meta(etier) {
  const n = Number(etier);
  if (n === 4) {
    return {
      label: 'etier=4 (E4 · 100% RAW KERNEL)',
      short: 'E4 · RAW KERNEL',
      cls: 'lv2-pill lv2-st-e4',
      cardCls: 'is-e4',
      tipKey: 'lab.quest.etier_e4',
    };
  }
  if (n === 5) {
    return {
      label: 'etier=5 (E3.5 · OFF-KERNEL GPU SPLIT)',
      short: 'E3.5 · OFF-KERNEL',
      cls: 'lv2-pill lv2-st-e5',
      cardCls: 'is-e5',
      tipKey: 'lab.quest.etier_e35',
    };
  }
  if (n === 3) {
    return {
      label: 'etier=3 (E3 · FORMAL BRIDGE)',
      short: 'E3 · BRIDGE',
      cls: 'lv2-pill lv2-st-e3',
      cardCls: 'is-e3',
      tipKey: 'lab.quest.etier_e3',
    };
  }
  return {
    label: `etier=${Number.isFinite(n) ? n : 0}`,
    short: `etier=${Number.isFinite(n) ? n : 0}`,
    cls: 'lv2-pill lv2-st-muted',
    cardCls: '',
    tipKey: 'lab.quest.etier_kernel',
  };
}

/**
 * Honest campaign badge: a campaign's etier is its TARGET until a signed run receipt exists.
 * Achieved only when status is DONE/VERIFIED AND an attestation/run receipt is present.
 */
export function campaignTierMeta(c = {}) {
  const tierVal = c.achieved_etier ?? c.target_etier ?? c.etier;
  const em = etierV2Meta(tierVal);
  const st = String(c.status || '').toUpperCase();
  const hasReceipt = Boolean(c.attestation_receipt || c.run_receipt);
  const achieved = hasReceipt && (/DONE|VERIFIED|COMPLETE/.test(st) || (c.achieved_etier !== null && c.achieved_etier !== undefined));
  if (achieved) return { ...em, achieved: true, gated: false, scopePrefix: '' };
  const n = Number(c.target_etier ?? c.etier);
  if (/G1|HUMAN|GATED/.test(st)) {
    return {
      label: `G1-HUMAN GATED · TARGET etier=${Number.isFinite(n) ? n : 5} (0 Turnstile bypass)`,
      short: 'G1-HUMAN GATED',
      cls: 'lv2-pill lv2-st-crit',
      cardCls: `${em.cardCls} is-gated`.trim(),
      tipKey: em.tipKey,
      achieved: false,
      gated: true,
      scopePrefix: 'TARGET ',
    };
  }
  const wave = String(c.wave || 'W?');
  return {
    label: `TARGET etier=${Number.isFinite(n) ? n : 0} · PLANNED ${wave} (no run receipt yet)`,
    short: `TARGET E${n === 5 ? '3.5' : n} · PLANNED`,
    cls: 'lv2-pill lv2-st-target',
    cardCls: `${em.cardCls} is-planned`.trim(),
    tipKey: em.tipKey,
    achieved: false,
    gated: false,
    scopePrefix: 'TARGET ',
  };
}

/**
 * Honest bridge badge: B1-B4 are etier=3 formal bridges over published summaries ONLY once the
 * W1 Lean lands (lean_status === 'merged' with theorem names). Until then: LEAN PENDING preview.
 */
export function bridgeTierMeta(b = {}) {
  const merged = String(b.lean_status || '').toLowerCase() === 'merged' && Array.isArray(b.theorems) && b.theorems.length > 0;
  if (merged) {
    return { ...etierV2Meta(3), merged: true, scopePrefix: '' };
  }
  return {
    label: `${b.wave || 'W1'} · LEAN PENDING · ILLUSTRATIVE UI PREVIEW (not kernel-checked)`,
    short: `${b.wave || 'W1'} · LEAN PENDING`,
    cls: 'lv2-pill lv2-st-target',
    cardCls: 'is-planned',
    tipKey: 'lab.v2.lean_pending',
    merged: false,
    scopePrefix: 'PLANNED ',
  };
}

export function spdxTierMeta(tier) {
  const t = String(tier || '').toUpperCase();
  if (t === 'CC0_PUBLIC_DOMAIN') {
    return { label: 'G0-SPDX: CC0 / PUBLIC DOMAIN', cls: 'lv2-pill lv2-st-cc0', fwCls: 'is-cc0' };
  }
  if (t === 'PERMISSIVE_RUNTIME') {
    return { label: 'G0-SPDX: PERMISSIVE RUNTIME', cls: 'lv2-pill lv2-st-perm', fwCls: 'is-perm' };
  }
  if (t === 'CC_BY_4_RUNTIME_ONLY') {
    return { label: 'G0-SPDX: CC-BY-4.0 RUNTIME-ONLY (0 B R2/GIT)', cls: 'lv2-pill lv2-st-ccby', fwCls: 'is-ccby' };
  }
  if (t === 'SPDX_NULL_EPHEMERAL_TMP_ONLY') {
    return { label: 'G0-SPDX: spdx=null WIPED /tmp ONLY', cls: 'lv2-pill lv2-st-null', fwCls: 'is-null' };
  }
  return { label: `G0-SPDX: ${t || 'UNCLASSIFIED'}`, cls: 'lv2-pill lv2-st-muted', fwCls: '' };
}

export function classifyPaddingBand(ratio) {
  if (ratio === null || ratio === undefined || !Number.isFinite(Number(ratio))) {
    return { band: 'na', label: 'exact / N/A', cls: 'lv2-pill lv2-st-muted' };
  }
  const r = Number(ratio);
  if (r <= 2.0) return { band: 'tight', label: `${r.toFixed(2)}x tight`, cls: 'lv2-pill lv2-st-tight' };
  if (r <= 10.0) return { band: 'moderate', label: `${r.toFixed(2)}x`, cls: 'lv2-pill lv2-st-mod' };
  if (r <= 100.0) return { band: 'padded', label: `${r.toFixed(1)}x padded`, cls: 'lv2-pill lv2-st-padded' };
  return { band: 'wide', label: `${r >= 1000 ? r.toExponential(1) : r.toFixed(0)}x wide`, cls: 'lv2-pill lv2-st-wide' };
}

export function filterOmnibusRows(rows, opts = {}) {
  const list = Array.isArray(rows) ? rows : [];
  const q = String(opts.query || '').trim().toLowerCase();
  const dom = String(opts.domain || 'ALL');
  const pr = String(opts.priorRegime || 'ALL');
  const cm = String(opts.containmentMode || 'ALL');
  const pad = String(opts.paddingBand || 'ALL');
  const sortBy = String(opts.sortBy || 'padding_desc');

  const out = list.filter((r) => {
    if (dom !== 'ALL' && (r.dom || '') !== dom) return false;
    if (pr !== 'ALL' && (r.prior_regime || 'DirectPriorFree') !== pr) return false;
    if (cm !== 'ALL' && (r.containment_mode || '') !== cm) return false;
    if (pad !== 'ALL') {
      const band = classifyPaddingBand(r.padding_ratio).band;
      if (pad === 'gt10' && !(r.padding_ratio !== null && r.padding_ratio !== undefined && Number(r.padding_ratio) > 10)) {
        return false;
      } else if (pad === 'le10' && !(r.padding_ratio !== null && r.padding_ratio !== undefined && Number(r.padding_ratio) <= 10)) {
        return false;
      } else if (pad !== 'gt10' && pad !== 'le10' && band !== pad) {
        return false;
      }
    }
    if (q) {
      const hay = `${r.id || ''} ${r.datum || ''} ${r.name || ''} ${r.thm || ''} ${r.mod || ''} ${r.dom || ''} ${r.doi || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  out.sort((a, b) => {
    if (sortBy === 'padding_desc') {
      const pa = a.padding_ratio === null || a.padding_ratio === undefined ? -1 : Number(a.padding_ratio);
      const pb = b.padding_ratio === null || b.padding_ratio === undefined ? -1 : Number(b.padding_ratio);
      if (pb !== pa) return pb - pa;
    } else if (sortBy === 'padding_asc') {
      const pa = a.padding_ratio === null || a.padding_ratio === undefined ? 1e18 : Number(a.padding_ratio);
      const pb = b.padding_ratio === null || b.padding_ratio === undefined ? 1e18 : Number(b.padding_ratio);
      if (pa !== pb) return pa - pb;
    } else if (sortBy === 'year_desc') {
      const ya = Number(a.yr || 0);
      const yb = Number(b.yr || 0);
      if (yb !== ya) return yb - ya;
    } else if (sortBy === 'domain') {
      const dCmp = String(a.dom || '').localeCompare(String(b.dom || ''));
      if (dCmp !== 0) return dCmp;
    }
    return String(a.id || a.datum || '').localeCompare(String(b.id || b.datum || ''));
  });
  return out;
}

/**
 * Pure deterministic float64 bridge evaluator for Lens 2 (B1-B4) — an ILLUSTRATIVE UI preview.
 * Not kernel-checked; W1 Lean bridges (etier=3) supersede these once merged.
 */
export function computeBridgeMetrics(bridgeId, params = {}) {
  if (bridgeId === 'B1') {
    const branch = params.branch === 'volkov' ? 'volkov' : 'akn';
    const aeAkn = { id: 'ae_akn', label: 'Fan 2023 a_e (AKN19/24)', val: 137.035999166, unc: 0.000000015, cls: 'lv2-svg-bar-neon' };
    // Volkov24 branch: Delta A_1^(10) = 0.846 x (alpha/pi)^5 shifts alpha^-1 by ~6.7e-9 -> ...1593
    const aeVolkov = { id: 'ae_volkov', label: 'Fan 2023 a_e (Volkov24)', val: 137.0359991593, unc: 0.000000015, cls: 'lv2-svg-bar-live' };
    const rb = { id: 'rb87', label: 'Morel 2020 Rb-87 recoil', val: 137.035999206, unc: 0.000000011, cls: 'lv2-svg-bar-pure' };
    const cs = { id: 'cs133', label: 'Parker 2018 Cs-133 recoil', val: 137.035999046, unc: 0.000000027, cls: 'lv2-svg-bar-crit' };
    const activeAe = branch === 'volkov' ? aeVolkov : aeAkn;
    const sigmaRbCs = Math.abs(rb.val - cs.val) / Math.hypot(rb.unc, cs.unc);
    const sigmaAeRb = Math.abs(activeAe.val - rb.val) / Math.hypot(activeAe.unc, rb.unc);
    const sigmaAeCs = Math.abs(activeAe.val - cs.val) / Math.hypot(activeAe.unc, cs.unc);
    // Same a_e measurement under two theory branches => fully correlated; shift / sigma_exp (not quadrature)
    const sigmaAknVolkov = Math.abs(aeAkn.val - aeVolkov.val) / aeAkn.unc;
    return {
      bridgeId: 'B1',
      branch,
      points: [rb, activeAe, branch === 'volkov' ? aeAkn : aeVolkov, cs],
      sigmaRbCs: Number(sigmaRbCs.toFixed(2)),
      sigmaAeRb: Number(sigmaAeRb.toFixed(2)),
      sigmaAeCs: Number(sigmaAeCs.toFixed(2)),
      sigmaAknVolkov: Number(sigmaAknVolkov.toFixed(2)),
      qhePrecisionPpb: '18-24 ppb (calculable-capacitor R_K; CODATA alias quarantined)',
      hydrogenLadder: 'Meyer 2000 1S-2S + PSI Mu-MASS 2S-2P (2025 update)',
      leanModules: [
        'PhysProof.Validation.ParticlePhysics.AlphaFromElectronGMinus2',
        'PhysProof.Validation.ParticlePhysics.ElectronGMinus2Test',
        'PhysProof.Validation.CondensedMatter.CasimirQHETest',
        'PhysProof.Validation.ParticlePhysics.HydrogenLikeLadderTest',
      ],
      negativeControl: 'PLANNED negative control (W1 Lean, not yet merged): swapping the Cs-133 recoil into the Rb-87 band, or dropping the 5-loop A_2^(10) branch delta, is intended to be rejected by the kernel.',
      provedNegativeControl: 'KERNEL-PROVED NEGATIVE CONTROLS (W1 etier=3 · AlphaFourWayBridge): five_loop_branch_resolves_recoil_clash_refuted proves the <0.44 sigma 5-loop shift cannot bridge the 5.49 sigma Rb-Cs clash; muonium_lamb_inconsistent_with_hydrogen_band refutes the hydrogen Lamb shift band (>4 sigma).',
    };
  }
  if (bridgeId === 'B2') {
    const tauBottle = Number.isFinite(Number(params.tauBottle)) ? Number(params.tauBottle) : 877.75;
    const tauBottleUnc = 0.36;
    const tauBeam = Number.isFinite(Number(params.tauBeam)) ? Number(params.tauBeam) : 887.7;
    const tauBeamUnc = 2.2;
    const lam = Number.isFinite(Number(params.lambdaRatio)) ? Number(params.lambdaRatio) : 1.27641;
    const sigmaBottleBeam = Math.abs(tauBeam - tauBottle) / Math.hypot(tauBottleUnc, tauBeamUnc);
    // Delta_R^V-free ratio: 2*Ft_0+ / (f_n^R * tau_n * ln(2) * (1 + 3*lambda^2)) ~= 1 under SM first-row consistency
    const ft0Plus = 3072.24; // Hardy-Towner 2020 (s)
    const fNeutronR = 1.71386; // f_n (1 + delta_R') = 1.6887 x 1.014902
    const vud0PlusSq = 0.94815; // |V_ud(0+ -> 0+)|^2 = 0.97373^2
    const ratioBottle = (2 * ft0Plus) / (fNeutronR * tauBottle * Math.LN2 * (1 + 3 * lam * lam));
    const ratioBeam = (2 * ft0Plus) / (fNeutronR * tauBeam * Math.LN2 * (1 + 3 * lam * lam));
    const vudBottleSq = vud0PlusSq * ratioBottle;
    const vudBeamSq = vud0PlusSq * ratioBeam;
    const vus = 0.22431;
    const vub = 0.00382;
    const deficitBottle = 1 - (vudBottleSq + vus * vus + vub * vub);
    const deficitBeam = 1 - (vudBeamSq + vus * vus + vub * vub);
    return {
      bridgeId: 'B2',
      tauBottle,
      tauBottleUnc,
      tauBeam,
      tauBeamUnc,
      lambdaRatio: lam,
      sigmaBottleBeam: Number(sigmaBottleBeam.toFixed(2)),
      ratioBottle: Number(ratioBottle.toFixed(5)),
      ratioBeam: Number(ratioBeam.toFixed(5)),
      deficitBottle: Number(deficitBottle.toFixed(5)),
      deficitBeam: Number(deficitBeam.toFixed(5)),
      ln2QuarantineNote: 'Exact ln(2) lifetime convention enforced: direct 879.55 s superallowed formula & HistoricalPDG2022GlobalFit quarantined in Wave 0.',
      leanModules: [
        'PhysProof.Validation.ParticlePhysics.NeutronLifetimeMasterFormula',
        'PhysProof.Validation.ParticlePhysics.CPViolationTest',
      ],
      negativeControl: 'PLANNED negative control (W1 Lean, not yet merged): inserting an uncancelled Delta_R^V radiative correction, or dropping ln(2), is intended to break the exact ratio identity.',
      provedNegativeControl: 'KERNEL-PROVED NEGATIVE CONTROLS (W1 etier=3 · VudNeutronSuperallowedRatio): beam_lifetime_restores_superallowed_vud_refuted proves NIST beam tau_n=887.7 s fails the Delta_R^V-free ratio concordance and lies outside the InputBox band (>4.3 sigma from UCNtau 877.75 s).',
    };
  }
  if (bridgeId === 'B3') {
    const alpha1 = Math.max(1.0, Math.min(1.25, Number.isFinite(Number(params.alpha1)) ? Number(params.alpha1) : 1.10));
    const spinChi = Math.max(0.0, Math.min(0.99, Number.isFinite(Number(params.spinChi)) ? Number(params.spinChi) : 0.68));
    const inGrmhdBand = alpha1 >= 1.06 && alpha1 <= 1.15;
    // Berti-Cardoso-Will / Leaver l=m=2 approximate rational enclosure (M*omega_220)
    const mOmega = 1.5251 - 1.1568 * Math.pow(1 - spinChi, 0.1292);
    const qualityQ = 0.7 + 1.4187 * Math.pow(1 - spinChi, -0.499);
    // Critical shadow diameter in units of GM/c^2 (2*sqrt(27) ~= 10.3923 for Schwarzschild, mild spin shift)
    const dCrit = 10.3923 * (1 - 0.045 * spinChi * spinChi);
    const dShadow = alpha1 * dCrit;
    const objects = [
      { id: 'GW250114', name: 'LVK GW250114 (Remnant)', massMsun: 62.7, log10M: 1.797, probe: 'l=m=2 Ringdown + Spinning A_Kerr(M,chi)' },
      { id: 'SgrA', name: 'EHT Sgr A* (230 GHz)', massMsun: 4.3e6, log10M: 6.633, probe: 'Shadow ring theta_d = 48.7 +/- 7.0 uas' },
      { id: 'M87', name: 'EHT M87* (230 GHz)', massMsun: 6.5e9, log10M: 9.813, probe: 'Shadow ring theta_d = 42.0 +/- 3.0 uas' },
    ];
    return {
      bridgeId: 'B3',
      alpha1: Number(alpha1.toFixed(3)),
      spinChi: Number(spinChi.toFixed(2)),
      inGrmhdBand,
      mOmega220: Number(mOmega.toFixed(4)),
      qualityQ220: Number(qualityQ.toFixed(3)),
      dCritUnits: Number(dCrit.toFixed(3)),
      dShadowUnits: Number(dShadow.toFixed(3)),
      massDecades: Number(Math.log10(6.5e9 / 62.7).toFixed(2)),
      curvatureDecades: Number((2 * Math.log10(6.5e9 / 62.7)).toFixed(1)),
      objects,
      leanModules: [
        'PhysProof.Validation.RawData.LvkKerrAreaCert',
        'PhysProof.Foundations.Holography.KerrAreaSpinBridge',
        'PhysProof.Validation.CosmologyGravity.KerrPoleOnShadow',
        'PhysProof.Foundations.Holography.AreaTheoremGW250114',
        'PhysProof.Validation.CosmologyGravity.GW250114MassesTest',
      ],
      c2LiveSummary: 'GW250114 disjoint +15.473 ms (CC0 H1->t0=0M) · rd220_221_6M dA=+138,392 km^2 · O4a P_det=0.652104 · O4b GR 76.9-79.8% (full-IMR & pickled .npy quarantined)',
      proofKey: 'c2_lvk_kerr_area_e35',
      negativeControl: 'PLANNED negative control (W1 Lean, not yet merged): substituting a Schwarzschild M^2 area proxy or full-IMR inspiral+ringdown covariance is intended to be rejected (W0 quarantined the 240000 < 400000 proxy).',
      provedNegativeControl: 'KERNEL-PROVED NEGATIVE CONTROLS (W1+W3 · KerrRingdownShadowBridge + KerrAreaSpinBridge + LvkKerrAreaCert): nine_mass_decade_bridge_refuted (exact 8.02 mass / 16 curvature decades); gw250114_tau_refutes_schwarzschild_band; sgra_shadow_resolves_kerr_spin_refuted; Schwarzschild proxy counterexample dA=-95.90 km^2; disjoint_gate_excludes_overlap & zero_pDet_blind_region_mutant.',
    };
  }
  // B4: Wave 3 C4 kernel-certified exact rational LDL^T covariance & affine Delta M_zp ray (CosmologyLDLCert + ExpansionGrowthBridge)
  const deltaMzp = Math.max(-0.08, Math.min(0.08, Number.isFinite(Number(params.deltaMzp)) ? Number(params.deltaMzp) : 0.0));
  // Exact rational witness from PhysProof.Validation.RawData.CosmologyLDLCert (BlackJAX 1.7.1 FP64 NSS, CMB+DESI+DESY5 v1.2)
  const w0Base = -0.75346;
  const waBase = -0.84452;
  const dw0Slope = 3.866;
  const dwaSlope = -11.31725;
  const w0Center = w0Base + dw0Slope * deltaMzp;
  const waCenter = waBase + dwaSlope * deltaMzp;
  const d0 = 33 / 10000;
  const l10 = -122 / 33;
  const d1 = 3629 / 330000;
  const dw0 = w0Center - (-1.0);
  const dwa = waCenter - 0.0;
  const y0 = dw0;
  const y1 = dwa - l10 * y0;
  const qForm = (y0 * y0) / d0 + (y1 * y1) / d1;
  const mahalanobisSigma = Math.sqrt(Math.max(0, qForm));
  const lcdmExcluded2Sig = qForm > 5.991465; // exact 2-dof 95% chi^2_crit (2-sigma = 6.180074 -> critical Delta M_zp* = -0.02688 mag)
  const h0Early = 68.43;
  const h0EarlyUnc = 0.27;
  const h0Shoes = 73.04;
  const h0ShoesUnc = 1.04;
  const sigmaH0 = Math.abs(h0Shoes - h0Early) / Math.hypot(h0EarlyUnc, h0ShoesUnc);
  return {
    bridgeId: 'B4',
    illustrative: false,
    ldltCertified: true,
    deltaMzp: Number(deltaMzp.toFixed(3)),
    w0Base,
    waBase,
    w0Center: Number(w0Center.toFixed(4)),
    waCenter: Number(waCenter.toFixed(4)),
    mahalanobisD2: Number(qForm.toFixed(2)),
    mahalanobisSigma: Number(mahalanobisSigma.toFixed(2)),
    lcdmExcluded2Sig,
    criticalDeltaMzpStar: -0.02688,
    sigmaH0: Number(sigmaH0.toFixed(2)),
    placeholderNote: 'C4 KERNEL-CERTIFIED LDL^T WITNESS (CosmologyLDLCert + ExpansionGrowthBridge): exact C=[[33/10000,-61/5000],[-61/5000,561/10000]] (L10=-122/33, D2=3629/330000) from FP64 BlackJAX 1.7.1 NSS; critical Delta M_zp*=-0.02688 mag; browser slider evaluates the certified affine ray in float64.',
    priorDichotomy: 'Pantheon+ (+0.26->-4.25) & DES-Dovekie (+1.99->-2.38): PRIOR_SENSITIVE_HOLD · Union3 & DESY5 v1.2: PRIOR_ROBUST (until Efstathiou -0.036 mag collapses d^2 19.14->4.47)',
    proofKey: 'c4_cosmology_ldlt_e35',
    h0Early: `${h0Early} +/- ${h0EarlyUnc} (P-ACT-LB2) · r_d=147.57 +/- 0.19 Mpc`,
    h0Late: `${h0Shoes} +/- ${h0ShoesUnc} (SH0ES) -> ${sigmaH0.toFixed(2)} sigma vs P-ACT-LB2 · CCHP JWST TRGB 70.39 +/- 1.94`,
    efstathiouOffset: 'Efstathiou 2408.07175: -0.0360 +/- 0.0080 mag (DES5Y dchi2 7.4 -> 2.5); C4 NSS -0.036 mag collapses d^2 19.14 -> 4.47 & flips Delta ln B +3.46 -> -4.11',
    desiTransposeGuard: 'VERIFIED (CosmologyLDLCert): typed (z_bin, ObservableTag) guard caught DESI DR2 Lya z=2.330 (DH_over_rs, DM_over_rs) transpose (max diff 0.000974 vs G6 TeX).',
    leanModules: [
      'PhysProof.Validation.RawData.CosmologyLDLCert',
      'PhysProof.Validation.CosmologyGravity.CMBTest',
    ],
    negativeControl: 'PLANNED negative control (W1/W3 Lean, not yet merged): permuting the DESI DR2 z=2.330 columns, or claiming Delta M_zp = 0 unconditionally, is intended to fail the typed-tag & rational LDL^T checks.',
    provedNegativeControl: 'KERNEL-PROVED NEGATIVE CONTROLS (W1+W3 · ExpansionGrowthBridge + CosmologyLDLCert): desi_dr2_lya_dm_dh_swap_refuted (>50 sigma); indefiniteLDLMutant (exact Schur d1=-91/82500 rejected); wrong-sign +0.036 mag mutant worsens d^2 -> 47.83 (>47); priorRobust_and_reversal_disjoint.',
  };
}

function fmtBytes(n) {
  const v = Number(n);
  if (!Number.isFinite(v) || v < 0) return '—';
  if (v < 1024) return `${v} B`;
  if (v < 1024 * 1024) return `${(v / 1024).toFixed(2)} KiB`;
  return `${(v / (1024 * 1024)).toFixed(2)} MiB`;
}

function fmtNumVal(v) {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
  const n = Number(v);
  if (n === 0) return '0';
  const abs = Math.abs(n);
  if (abs >= 1e5 || abs < 1e-3) return n.toExponential(3);
  return Number(n.toPrecision(6)).toString();
}

function fmtBound(kind, lo, hi) {
  const k = String(kind || '?');
  if (lo !== null && lo !== undefined && hi !== null && hi !== undefined) {
    const lBr = k === 'Ioc' || k === 'Ioo' ? '(' : '[';
    const rBr = k === 'Ico' || k === 'Ioo' ? ')' : ']';
    return `${lBr}${fmtNumVal(lo)}, ${fmtNumVal(hi)}${rBr}`;
  }
  if (lo !== null && lo !== undefined) return `${k} >= ${fmtNumVal(lo)}`;
  if (hi !== null && hi !== undefined) return `${k} <= ${fmtNumVal(hi)}`;
  return k;
}

async function fetchJsonWithFallback(primary, fallback) {
  for (const url of [primary, fallback]) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch (_) {}
  }
  throw new Error(`Unable to fetch ${primary} or ${fallback}`);
}

function buildFourTupleBar({ etier, target_etier, causal_status, kernel_scope, off_kernel_scope }, overrideMeta = null) {
  const bar = domEl('div', 'lv2-tuple-bar');
  const em = overrideMeta || etierV2Meta(target_etier ?? etier);
  const pfx = em.scopePrefix || '';
  bar.appendChild(tip(domEl('span', em.cls, em.label), em.tipKey));
  bar.appendChild(tip(domEl('span', 'lv2-pill lv2-st-gate', `causal=${causal_status || 'RetrospectiveCanonical'}`), 'lab.quest.causal'));
  for (const [k, v] of [
    [`${pfx}KERNEL SCOPE`, kernel_scope || '—'],
    [`${pfx}OFF-KERNEL SCOPE`, off_kernel_scope || 'None'],
  ]) {
    const row = tip(domEl('div', 'lv2-tuple-row'), 'lab.quest.kernel_scope');
    row.append(domEl('span', 'lv2-tuple-k', k), domEl('span', 'lv2-tuple-v', v));
    bar.appendChild(row);
  }
  return bar;
}

function buildPaddingHistogramSvg(rows) {
  const counts = { tight: 0, moderate: 0, padded: 0, wide: 0, na: 0 };
  for (const r of rows) {
    const b = classifyPaddingBand(r.padding_ratio).band;
    counts[b] = (counts[b] || 0) + 1;
  }
  const bars = [
    { key: 'tight', label: '<=2x tight', cls: 'lv2-svg-bar-pure', n: counts.tight },
    { key: 'moderate', label: '2-10x mod', cls: 'lv2-svg-bar-live', n: counts.moderate },
    { key: 'padded', label: '10-100x pad', cls: 'lv2-svg-bar-warn', n: counts.padded },
    { key: 'wide', label: '>100x wide', cls: 'lv2-svg-bar-crit', n: counts.wide },
    { key: 'na', label: 'exact / N/A', cls: 'lv2-svg-bar-pillar', n: counts.na },
  ];
  const maxN = Math.max(1, ...bars.map((b) => b.n));
  const W = 440;
  const H = 128;
  const padL = 86;
  const padR = 46;
  const barW = W - padL - padR;
  const svg = svgEl('svg', {
    class: 'lv2-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': 'Omnibus padding_ratio distribution across verified intervals',
  });
  bars.forEach((b, i) => {
    const y = 10 + i * 22;
    const w = Math.max(b.n > 0 ? 3 : 0, Math.round((b.n / maxN) * barW));
    const lbl = svgEl('text', { x: padL - 8, y: y + 12, class: 'lv2-svg-axis', 'text-anchor': 'end' });
    lbl.textContent = b.label;
    svg.appendChild(lbl);
    svg.appendChild(svgEl('rect', { x: padL, y: y + 2, width: barW, height: 13, rx: 1.5, class: 'lv2-cu-bg' }));
    if (w > 0) {
      svg.appendChild(svgEl('rect', { x: padL, y: y + 2, width: w, height: 13, rx: 1.5, class: b.cls }));
    }
    const val = svgEl('text', { x: padL + barW + 6, y: y + 12, class: 'lv2-svg-lbl' });
    val.textContent = String(b.n);
    svg.appendChild(val);
  });
  return svg;
}

function buildB1Svg(metrics) {
  const W = 520;
  const H = 172;
  const padL = 172;
  const padR = 22;
  const plotW = W - padL - padR;
  const minX = 137.03599899;
  const maxX = 137.03599924;
  const toX = (v) => padL + ((v - minX) / (maxX - minX)) * plotW;

  const svg = svgEl('svg', {
    class: 'lv2-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': 'Fine-structure constant 4-way comparison showing Rb-87, Cs-133, and dual 5-loop QED a_e branches',
  });
  for (const tick of [137.03599902, 137.03599909, 137.03599916, 137.03599923]) {
    const x = toX(tick);
    svg.appendChild(svgEl('line', { x1: x.toFixed(1), y1: 12, x2: x.toFixed(1), y2: H - 26, class: 'lv2-svg-grid' }));
    const t = svgEl('text', { x: x.toFixed(1), y: H - 10, class: 'lv2-svg-axis', 'text-anchor': 'middle' });
    t.textContent = `.${tick.toFixed(9).slice(-6)}`;
    svg.appendChild(t);
  }
  const foot = svgEl('text', { x: padL - 10, y: H - 10, class: 'lv2-svg-axis', 'text-anchor': 'end' });
  foot.textContent = '137.035999 +';
  svg.appendChild(foot);

  metrics.points.forEach((pt, idx) => {
    const y = 30 + idx * 30;
    const cx = toX(pt.val);
    const xLo = toX(pt.val - pt.unc);
    const xHi = toX(pt.val + pt.unc);
    const lbl = svgEl('text', { x: padL - 8, y: y + 4, class: 'lv2-svg-lbl', 'text-anchor': 'end' });
    lbl.textContent = pt.label;
    svg.appendChild(lbl);
    svg.appendChild(svgEl('line', { x1: xLo.toFixed(1), y1: y, x2: xHi.toFixed(1), y2: y, class: 'lv2-svg-err' }));
    svg.appendChild(svgEl('line', { x1: xLo.toFixed(1), y1: y - 5, x2: xLo.toFixed(1), y2: y + 5, class: 'lv2-svg-err' }));
    svg.appendChild(svgEl('line', { x1: xHi.toFixed(1), y1: y - 5, x2: xHi.toFixed(1), y2: y + 5, class: 'lv2-svg-err' }));
    svg.appendChild(svgEl('circle', { cx: cx.toFixed(1), cy: y, r: 4.5, class: pt.cls }));
  });
  return svg;
}

function buildB2Svg(metrics) {
  const W = 520;
  const H = 132;
  const padL = 160;
  const padR = 26;
  const plotW = W - padL - padR;
  const minX = 874;
  const maxX = 893;
  const toX = (v) => padL + ((v - minX) / (maxX - minX)) * plotW;

  const svg = svgEl('svg', {
    class: 'lv2-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': 'Neutron lifetime UCN bottle versus cold-neutron beam tension comparison',
  });
  for (const tick of [875, 880, 885, 890]) {
    const x = toX(tick);
    svg.appendChild(svgEl('line', { x1: x.toFixed(1), y1: 12, x2: x.toFixed(1), y2: H - 24, class: 'lv2-svg-grid' }));
    const t = svgEl('text', { x: x.toFixed(1), y: H - 9, class: 'lv2-svg-axis', 'text-anchor': 'middle' });
    t.textContent = `${tick} s`;
    svg.appendChild(t);
  }
  const rows = [
    { label: 'UCNtau Bottle', val: metrics.tauBottle, unc: metrics.tauBottleUnc, cls: 'lv2-svg-bar-pure' },
    { label: 'Quarantined 879.55 s', val: 879.55, unc: 0.45, cls: 'lv2-svg-bar-warn' },
    { label: 'NIST Cold Beam', val: metrics.tauBeam, unc: metrics.tauBeamUnc, cls: 'lv2-svg-bar-crit' },
  ];
  rows.forEach((r, idx) => {
    const y = 30 + idx * 30;
    const lbl = svgEl('text', { x: padL - 8, y: y + 4, class: 'lv2-svg-lbl', 'text-anchor': 'end' });
    lbl.textContent = r.label;
    svg.appendChild(lbl);
    const xLo = toX(r.val - r.unc);
    const xHi = toX(r.val + r.unc);
    svg.appendChild(svgEl('line', { x1: xLo.toFixed(1), y1: y, x2: xHi.toFixed(1), y2: y, class: 'lv2-svg-err' }));
    svg.appendChild(svgEl('circle', { cx: toX(r.val).toFixed(1), cy: y, r: 4.5, class: r.cls }));
  });
  return svg;
}

function buildB3Svg(metrics) {
  const W = 520;
  const H = 148;
  const padL = 44;
  const padR = 26;
  const plotW = W - padL - padR;
  const toX = (logM) => padL + ((logM - 1) / 9.5) * plotW;

  const svg = svgEl('svg', {
    class: 'lv2-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': '8.02-decade Kerr mass ladder (16 curvature decades) from GW250114 to Sgr A* and M87*',
  });
  // GRMHD calibration band visual indicator
  for (let d = 1; d <= 10; d += 1) {
    const x = toX(d);
    svg.appendChild(svgEl('line', { x1: x.toFixed(1), y1: 18, x2: x.toFixed(1), y2: H - 30, class: 'lv2-svg-grid' }));
    const t = svgEl('text', { x: x.toFixed(1), y: H - 12, class: 'lv2-svg-axis', 'text-anchor': 'middle' });
    t.textContent = `10^${d}`;
    svg.appendChild(t);
  }
  svg.appendChild(svgEl('line', { x1: padL, y1: 68, x2: W - padR, y2: 68, class: 'lv2-svg-err' }));
  const clsMap = ['lv2-svg-bar-neon', 'lv2-svg-bar-pure', 'lv2-svg-bar-pillar'];
  metrics.objects.forEach((obj, idx) => {
    const x = toX(obj.log10M);
    svg.appendChild(svgEl('circle', { cx: x.toFixed(1), cy: 68, r: 6.5, class: clsMap[idx] || 'lv2-svg-bar-neon' }));
    const lbl = svgEl('text', { x: x.toFixed(1), y: idx === 1 ? 46 : 94, class: 'lv2-svg-lbl', 'text-anchor': 'middle' });
    lbl.textContent = obj.id;
    svg.appendChild(lbl);
    const sub = svgEl('text', { x: x.toFixed(1), y: idx === 1 ? 58 : 107, class: 'lv2-svg-val', 'text-anchor': 'middle' });
    sub.textContent = idx === 0 ? '62.7 Msun' : idx === 1 ? '4.3e6 Msun' : '6.5e9 Msun';
    svg.appendChild(sub);
  });
  return svg;
}

function buildB4Svg(metrics) {
  const W = 520;
  const H = 166;
  const padL = 56;
  const padR = 24;
  const padT = 16;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const toX = (w0) => padL + ((w0 - (-1.25)) / 0.75) * plotW;
  const toY = (wa) => padT + ((0.5 - wa) / 2.2) * plotH;

  const svg = svgEl('svg', {
    class: 'lv2-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': 'Illustrative float64 Delta M_zp-conditioned (w_0, w_a) ellipse relative to LambdaCDM (-1, 0)',
  });
  for (const w0t of [-1.2, -1.0, -0.8, -0.6]) {
    const x = toX(w0t);
    svg.appendChild(svgEl('line', { x1: x.toFixed(1), y1: padT, x2: x.toFixed(1), y2: H - padB, class: 'lv2-svg-grid' }));
    const t = svgEl('text', { x: x.toFixed(1), y: H - 10, class: 'lv2-svg-axis', 'text-anchor': 'middle' });
    t.textContent = `w0=${w0t.toFixed(1)}`;
    svg.appendChild(t);
  }
  for (const wat of [0.0, -0.8, -1.5]) {
    const y = toY(wat);
    svg.appendChild(svgEl('line', { x1: padL, y1: y.toFixed(1), x2: W - padR, y2: y.toFixed(1), class: 'lv2-svg-grid' }));
    const t = svgEl('text', { x: padL - 6, y: (y + 3).toFixed(1), class: 'lv2-svg-axis', 'text-anchor': 'end' });
    t.textContent = wat.toFixed(1);
    svg.appendChild(t);
  }
  // G6-sourced baseline (DESI+CMB+DESY5: w0=-0.752, wa=-0.86) + illustrative shifted ellipse
  const baseX = toX(metrics.w0Base ?? -0.752);
  const baseY = toY(metrics.waBase ?? -0.86);
  svg.appendChild(svgEl('ellipse', {
    cx: baseX.toFixed(1), cy: baseY.toFixed(1), rx: 44, ry: 22,
    transform: `rotate(24 ${baseX.toFixed(1)} ${baseY.toFixed(1)})`,
    class: 'lv2-svg-ell-lcdm',
  }));
  const shX = toX(metrics.w0Center);
  const shY = toY(metrics.waCenter);
  svg.appendChild(svgEl('ellipse', {
    cx: shX.toFixed(1), cy: shY.toFixed(1), rx: 44, ry: 22,
    transform: `rotate(24 ${shX.toFixed(1)} ${shY.toFixed(1)})`,
    class: 'lv2-svg-ell-shift',
  }));
  svg.appendChild(svgEl('circle', { cx: shX.toFixed(1), cy: shY.toFixed(1), r: 4, class: 'lv2-svg-bar-warn' }));
  // LambdaCDM (-1, 0) marker
  const lx = toX(-1.0);
  const ly = toY(0.0);
  svg.appendChild(svgEl('circle', { cx: lx.toFixed(1), cy: ly.toFixed(1), r: 5, class: 'lv2-svg-bar-pure' }));
  const ll = svgEl('text', { x: (lx - 8).toFixed(1), y: (ly - 7).toFixed(1), class: 'lv2-svg-lbl', 'text-anchor': 'end' });
  ll.textContent = 'LambdaCDM (-1, 0)';
  svg.appendChild(ll);
  const illus = svgEl('text', { x: W - padR - 2, y: padT + 10, class: 'lv2-svg-note', 'text-anchor': 'end' });
  illus.textContent = 'C4 KERNEL-CERTIFIED LDL^T (CosmologyLDLCert · client SVG)';
  svg.appendChild(illus);
  return svg;
}

function buildCuBarSvg(spentCu, capCu) {
  const cap = Math.max(0.01, Number(capCu) || 40);
  const spent = Math.max(0, Number(spentCu) || 0);
  const frac = Math.min(1, spent / cap);
  const W = 240;
  const H = 10;
  const fillW = Math.max(spent > 0 ? 3 : 0, Math.round(frac * (W - 2)));
  const svg = svgEl('svg', {
    class: 'lv2-cu-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': `Colab CU meter ${spent.toFixed(2)} of ${cap.toFixed(1)} CU program cap`,
  });
  svg.appendChild(svgEl('rect', { x: 0.5, y: 0.5, width: W - 1, height: H - 1, rx: 2, class: 'lv2-cu-bg' }));
  if (fillW > 0) {
    svg.appendChild(svgEl('rect', {
      x: 1, y: 1, width: fillW, height: H - 2, rx: 1.5,
      class: frac >= 0.75 ? 'lv2-cu-fill-warn' : 'lv2-cu-fill',
    }));
  }
  return svg;
}

export async function mountLabV2Panel(rootEl, opts = {}) {
  ensureLabV2Css();
  const {
    initialLens = 'campaigns',
    onLensChange = null,
    onSwitchLabTab = null,
    onVerifyProof = null,
    onOpenSource = null,
    onOpenInIndex = null,
  } = opts;

  rootEl.textContent = '';
  const wrap = domEl('div', 'lv2-root');
  rootEl.appendChild(wrap);

  let activeLens = V2_LENSES.some((l) => l.id === initialLens) ? initialLens : 'campaigns';
  let v2Doc = null;
  let campaignsDoc = null;
  let omnibusDoc = null;
  let questDoc = null;
  let campaignsPromise = null;
  let omnibusPromise = null;
  let questPromise = null;

  const loadingHint = domEl('div', 'lv2-banner', 'Loading /lab-v2.json (2-tier lazy 3-shard #lab v2 metadata)…');
  wrap.appendChild(loadingHint);

  try {
    v2Doc = await fetchJsonWithFallback('/lab-v2.json', '/data/lab-v2.json');
  } catch (err) {
    wrap.textContent = '';
    wrap.appendChild(domEl('div', 'lab-err-msg', `Failed to load #lab v2 metadata: ${err.message || err}`));
    return { setLens() {}, getLens: () => activeLens, destroy() {} };
  }

  wrap.textContent = '';

  const engineStatusEl = tip(
    domEl('span', 'lv2-pill lv2-st-e4', `ED25519 ENGINE-ATTEST PINNED · ${ENGINE_ATTEST_PUBKEY_PREFIX}…`),
    'lab.v2.cu_receipt'
  );

  // === Top Banner ===
  const banner = tip(domEl('div', 'lv2-banner'), 'lab.v2.architecture');
  const bLeft = domEl('div', 'lv2-banner-left');
  bLeft.append(
    domEl('span', 'lv2-banner-tag', `PPL-LAB-V2 · ${v2Doc.charter_id || 'CNL-20261214-15F6'}`),
    domEl(
      'span',
      '',
      'Two-tier lazy 3-shard empirical observatory · +0 B cold boot on / · 0 B PPLG v3 ABI drift · zero bundled non-CC0 raw data.'
    )
  );
  const bRight = domEl('div', 'lv2-banner-right');
  const shaShort = String(v2Doc.physproof_sha || '').slice(0, 10) || 'pinned';
  bRight.append(
    domEl('span', 'lv2-pill lv2-st-neon', `PhysProof @ ${shaShort}`),
    engineStatusEl
  );
  banner.append(bLeft, bRight);
  wrap.appendChild(banner);

  // === Top KPI Strip ===
  const os = v2Doc.omnibus_summary || {};
  const kpiGrid = domEl('div', 'lv2-kpi-grid');
  const kpis = [
    ['OMNIBUS PREDICTIONS', String(os.predictions_count ?? 258), `DirectPriorFree: ${os.prior_regimes?.DirectPriorFree ?? 249} · Cond: ${os.prior_regimes?.ConditionalBranch ?? 9}`, 'is-pure', 'lab.v2.prior_regime'],
    ['REFUTATIONS & BANDS', `${os.refutations_count ?? 95} / ${os.bands_count ?? 60}`, 'Falsified rival bands / paper enclosures', 'is-live', 'lab.v2.lens_omnibus'],
    ['PADDED >10x BOUNDS', String(os.padded_gt_10x_count ?? 101), 'Exposed transparently via padding_ratio', 'is-sorry', 'lab.v2.padding_ratio'],
    ['RAW E4 DISCHARGES', String(os.raw_e4_count ?? 1), '100% raw-count kernel closures (etier=4)', 'is-neon', 'lab.quest.etier_e4'],
    ['3-SHARD GZIP BUDGET', `${fmtBytes(v2Doc.shards?.lab_omnibus?.gz_bytes)} / ${fmtBytes(v2Doc.shards?.lab_campaigns?.gz_bytes)}`, 'Omnibus (<=65 KiB) / Campaigns (<=25 KiB)', 'is-pure', 'lab.v2.architecture'],
  ];
  for (const [k, v, s, cls, tk] of kpis) {
    const cell = tip(domEl('div', 'lv2-kpi'), tk);
    cell.append(domEl('span', 'lv2-kpi-k', k), domEl('span', `lv2-kpi-v ${cls}`.trim(), v), domEl('span', 'lv2-kpi-s', s));
    kpiGrid.appendChild(cell);
  }
  wrap.appendChild(kpiGrid);

  // === 5-Lens Navigation Bar ===
  const lensBar = domEl('div', 'lv2-lens-bar');
  lensBar.setAttribute('role', 'tablist');
  lensBar.setAttribute('aria-label', 'Empirical Lab v2 Five Lenses');
  const lensBtns = new Map();
  const lensPanels = new Map();

  for (const lens of V2_LENSES) {
    const btn = tip(domEl('button', `lv2-lens-btn${lens.id === activeLens ? ' active' : ''}`), lens.tipKey);
    btn.type = 'button';
    btn.id = `lv2-lens-btn-${lens.id}`;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', lens.id === activeLens ? 'true' : 'false');
    btn.append(
      domEl('span', 'lv2-lens-num', lens.num),
      domEl('span', 'lv2-lens-lbl', lens.label),
      domEl('span', 'lv2-lens-meta', `${lens.shard} · ${lens.budget}`)
    );
    btn.addEventListener('click', () => setLens(lens.id, true));
    lensBtns.set(lens.id, btn);
    lensBar.appendChild(btn);

    const panel = domEl('div', 'lv2-lens-panel');
    panel.id = `lv2-panel-${lens.id}`;
    panel.hidden = lens.id !== activeLens;
    lensPanels.set(lens.id, panel);
  }
  wrap.appendChild(lensBar);
  for (const panel of lensPanels.values()) wrap.appendChild(panel);

  // Lazy shard loaders
  function ensureCampaignsDoc() {
    if (!campaignsPromise) {
      campaignsPromise = fetchJsonWithFallback('/lab-campaigns.json', '/data/lab-campaigns.json')
        .then((d) => { campaignsDoc = d; return d; });
    }
    return campaignsPromise;
  }

  function ensureOmnibusDoc() {
    if (!omnibusPromise) {
      omnibusPromise = fetchJsonWithFallback('/lab-omnibus.json', '/data/lab-omnibus.json')
        .then((d) => { omnibusDoc = d; return d; });
    }
    return omnibusPromise;
  }

  function ensureQuestDoc() {
    if (!questPromise) {
      questPromise = fetchJsonWithFallback('/lab-quest.json', '/data/lab-quest.json')
        .then((d) => { questDoc = d; return d; });
    }
    return questPromise;
  }

  // -------------------------------------------------------------------------
  // LENS 1: CAMPAIGNS E4 / E3.5 (/lab-campaigns.json, <=25 KiB gz)
  // -------------------------------------------------------------------------
  let lens1Mounted = false;
  async function mountLens1() {
    if (lens1Mounted) return;
    lens1Mounted = true;
    const host = lensPanels.get('campaigns');
    host.textContent = '';
    host.appendChild(domEl('div', 'lv2-panel', 'Fetching /lab-campaigns.json (<=25 KiB gz)…'));
    let doc;
    try {
      doc = await ensureCampaignsDoc();
    } catch (err) {
      host.textContent = '';
      host.appendChild(domEl('div', 'lab-err-msg', `Campaign shard error: ${err.message || err}`));
      lens1Mounted = false;
      return;
    }

    host.textContent = '';
    const panel = domEl('section', 'lv2-panel');
    const hdr = tip(domEl('div', 'lv2-panel-hdr'), 'lab.v2.lens_campaigns');
    hdr.append(
      domEl('span', 'lv2-panel-title', 'LENS 1 · COLAB-GPU CAMPAIGNS (C1–C5 · SPLIT C3a/C3b)'),
      domEl('span', 'lv2-panel-sub', 'Target 4-tuple (etier, causal_status, kernel_scope, off_kernel_scope) · achieved badge requires signed run receipt')
    );

    // Lane-B budget & G0-SPDX 4-tier firewall bar
    const lb = doc.lane_b_budget || {};
    const fw = doc.spdx_firewall || {};
    const fwGrid = domEl('div', 'lv2-firewall-grid');
    const fwItems = [
      ['CC0_PUBLIC_DOMAIN', 'May enter PhysProof (CC0-1.0) & R2 digests; zero bundled raw files.', 'is-cc0'],
      ['PERMISSIVE_RUNTIME', 'MIT / Apache-2.0 / BSD tooling confined to physproof-forge runtime.', 'is-perm'],
      ['CC_BY_4_RUNTIME_ONLY', 'Attribution-pinned runtime reads only; 0 B copied into PhysProof or R2.', 'is-ccby'],
      ['SPDX_NULL_EPHEMERAL_TMP', `Wiped /tmp RAM-disk only · zero_non_cc0=${String(Boolean(fw.zero_non_cc0_in_physproof_and_r2))}`, 'is-null'],
    ];
    for (const [k, v, cls] of fwItems) {
      const c = tip(domEl('div', `lv2-fw-cell ${cls}`), 'lab.v2.spdx_firewall');
      c.append(domEl('span', 'lv2-fw-k', k), domEl('span', 'lv2-fw-v', v));
      fwGrid.appendChild(c);
    }

    const budgetBar = tip(domEl('div', 'lv2-filter-row'), 'lab.v2.cu_receipt');
    budgetBar.append(
      domEl('span', 'lv2-pill lv2-st-neon', `LANE-B CAP: ${lb.program_cap_cu ?? 40} CU PROGRAM`),
      domEl('span', 'lv2-pill lv2-st-live', `PER-RUN <= ${lb.per_run_cap_cu ?? 15} CU · DAILY <= ${lb.daily_cap_cu ?? 25} CU`),
      domEl('span', 'lv2-pill lv2-st-pure', `RESERVE FLOOR >= ${lb.reserve_floor_cu ?? 3500} CU`),
      domEl('span', 'lv2-pill lv2-st-warn', `TTL WATCHDOG: ${lb.gpu_ttl_minutes ?? 90}m GPU / ${lb.cpu_ttl_minutes ?? 120}m CPU`),
      domEl('span', 'lv2-pill lv2-st-crit', `LOCAL GPU BAN: ${lb.daytime_local_gpu_ban || '07:00-01:00'}`)
    );

    // Filter controls
    let campFilter = 'ALL';
    const filterBar = domEl('div', 'lv2-filter-row');
    const filterDefs = [
      ['ALL', 'ALL CAMPAIGNS (6)'],
      ['VERIFIED', 'VERIFIED (RECEIPTED)'],
      ['E4', 'etier=4 (E4)'],
      ['E5', 'etier=5 (E3.5)'],
      ['W2', 'WAVE 2 (CPU / L4)'],
      ['W3', 'WAVE 3 (FP64 COSMO & LVK)'],
    ];
    const fBtns = new Map();
    const cardsGrid = domEl('div', 'lv2-camp-grid');

    function fmtReceipt(val) {
      if (!val) return '';
      if (typeof val === 'string') return val.length > 36 ? `${val.slice(0, 32)}…` : val;
      if (typeof val === 'object') {
        const tag = val.receipt_id || val.sha256 || val.signature || val.id || '';
        const cu = val.cu_spent !== undefined ? ` (${Number(val.cu_spent).toFixed(2)} CU)` : '';
        return tag ? `${String(tag).slice(0, 28)}…${cu}` : `verified${cu}`;
      }
      return String(val);
    }

    function renderCampaignCards() {
      const list = Array.isArray(doc.campaigns) ? doc.campaigns : [];
      const shown = list.filter((c) => {
        const tierNum = Number(c.achieved_etier ?? c.target_etier ?? c.etier);
        if (campFilter === 'VERIFIED') return campaignTierMeta(c).achieved;
        if (campFilter === 'E4') return tierNum === 4;
        if (campFilter === 'E5') return tierNum === 5;
        if (campFilter === 'W2') return String(c.wave || '').includes('W2');
        if (campFilter === 'W3') return String(c.wave || '').includes('W3');
        return true;
      });
      cardsGrid.textContent = '';
      for (const c of shown) {
        const tm = campaignTierMeta(c);
        const sp = spdxTierMeta(c.spdx_tier);
        const card = domEl('article', `lv2-camp-card ${tm.cardCls}`.trim());
        card.dataset.campaignId = String(c.id || '');

        const top = domEl('div', 'lv2-camp-top');
        top.append(
          tip(domEl('span', 'lv2-camp-id', `${c.id} · ${c.wave || 'W?'}`), 'lab.v2.lens_campaigns'),
          tip(domEl('span', 'lv2-pill lv2-st-gate', `GATE ${c.gate || 'G0'}`), 'lab.quest.go_gate')
        );
        const title = tip(domEl('h3', 'lv2-camp-title', c.title || c.id), tm.tipKey);

        const spentNum = c.cu_spent !== undefined && c.cu_spent !== null ? Number(c.cu_spent) : null;
        const budgetNum = Number(c.cu_budget ?? 0);
        const fmtCu = (v) => (v > 0 && v < 0.1 ? v.toFixed(3) : v.toFixed(2));
        const cuText = spentNum !== null && (tm.achieved || spentNum > 0)
          ? `CU: ${fmtCu(spentNum)} / ${budgetNum.toFixed(2)}`
          : `BUDGET: ${budgetNum.toFixed(2)} CU`;
        const stPillCls = tm.achieved ? 'lv2-pill lv2-st-e4' : tm.gated ? 'lv2-pill lv2-st-crit' : 'lv2-pill lv2-st-target';
        const stLabel = tm.achieved
          ? `STATUS: ${String(c.status || 'VERIFIED').toUpperCase()}`
          : tm.gated
            ? 'STATUS: G1-HUMAN GATED'
            : `STATUS: ${String(c.status || `PLANNED_${c.wave || 'W2'}`).toUpperCase()}`;

        const badgeRow = domEl('div', 'lv2-tags-row');
        badgeRow.append(
          tip(domEl('span', 'lv2-pill lv2-st-neon', `SKU: ${c.sku || 'cpu-highram'}`), 'lab.quest.sku'),
          tip(domEl('span', 'lv2-pill lv2-st-live', cuText), 'lab.v2.cu_receipt'),
          tip(domEl('span', sp.cls, sp.label), 'lab.v2.spdx_firewall'),
          tip(domEl('span', stPillCls, stLabel), tm.tipKey)
        );
        if (c.fp64_hardware) {
          const fbNote = c.gpu_fallback_reason ? ' (A100/H100 503 fallback)' : '';
          badgeRow.appendChild(tip(domEl('span', 'lv2-pill lv2-st-gate', `FP64: ${c.fp64_hardware}${fbNote}`), 'lab.v2.fp64_fallback'));
        }

        const tupleBar = buildFourTupleBar(c, tm);

        const metaGrid = domEl('div', 'lv2-meta-grid');
        const merkleText = c.merkle_root
          ? `${String(c.merkle_root).slice(0, 28)}…`
          : 'Client File.slice() SHA-256 Merkle pinned on Wave 2/3 run (0 B raw data bundled)';
        const activeReceipt = c.attestation_receipt || c.run_receipt;
        const receiptText = c.attestation_receipt
          ? `Ed25519 attested · ${fmtReceipt(c.attestation_receipt)}`
          : c.run_receipt
            ? `Colab run receipt · ${fmtReceipt(c.run_receipt)} (Ed25519 attestation separate)`
            : tm.gated
              ? 'Awaiting 1-time human interactive HEPData download + SHA-256/ATTRIBUTION.json pin'
              : `Ed25519 pubkey ${ENGINE_ATTEST_PUBKEY_PREFIX}… · ${c.wave || 'W2'} CU receipt pending run`;
        const kvRows = [
          ['G0-SPDX ATTRIBUTION / FIREWALL', c.spdx_label || '—', '', 'lab.v2.spdx_firewall'],
          ['MERKLE / ARCHIVE PROVENANCE', merkleText, c.merkle_root ? 'is-pure' : '', 'lab.v2.merkle_pin'],
          ['RUN / ENGINE-ATTEST CU RECEIPT', receiptText, activeReceipt ? 'is-pure' : tm.gated ? 'is-crit' : 'is-sorry', 'lab.v2.cu_receipt'],
          ['TARGETS', Array.isArray(c.targets) ? c.targets.join(' · ') : '—', 'is-neon', 'lab.v2.lens_campaigns'],
        ];
        if (c.headline_metrics) {
          const hmText = typeof c.headline_metrics === 'string'
            ? c.headline_metrics
            : Object.entries(c.headline_metrics).map(([mk, mv]) => `${mk}=${mv}`).join(' · ');
          if (hmText) kvRows.push(['VERIFIED HEADLINE METRICS', hmText, 'is-pure', 'lab.v2.lens_campaigns']);
        }
        for (const [k, v, vCls, tk] of kvRows) {
          const kv = tip(domEl('div', 'lv2-kv'), tk);
          kv.append(domEl('span', 'lv2-kv-k', k), domEl('span', `lv2-kv-v ${vCls}`.trim(), v));
          metaGrid.appendChild(kv);
        }

        const actions = domEl('div', 'lv2-actions');
        const pKeys = [];
        if (Array.isArray(c.proof_keys)) {
          for (const k of c.proof_keys) if (k && !pKeys.includes(k)) pKeys.push(String(k));
        }
        if (Array.isArray(c.wasm_proofs)) {
          for (const wp of c.wasm_proofs) {
            const wk = typeof wp === 'string' ? wp : wp?.key;
            if (wk && !pKeys.includes(wk)) pKeys.push(String(wk));
          }
        }
        if (c.proof_key && !pKeys.includes(c.proof_key)) pKeys.unshift(String(c.proof_key));
        if (pKeys.length === 0 && Array.isArray(c.raw_discharges_linked) && c.raw_discharges_linked.length > 0) {
          pKeys.push('hensen2015_e4');
        }
        for (const pk of pKeys) {
          const bVer = tip(
            domEl(
              'button',
              'btn btn-xs btn-verify',
              pKeys.length > 1 ? `VERIFY ${pk} (nanoda_lib)` : 'VERIFY IN BROWSER (nanoda_lib)'
            ),
            'lab.quest.verify_wasm'
          );
          bVer.type = 'button';
          bVer.dataset.proofKey = pk;
          bVer.dataset.tipLive = `${pk} · nanoda_lib 0.4.33 browser kernel verification`;
          bVer.addEventListener('click', () => onVerifyProof?.(pk));
          actions.appendChild(bVer);
        }

        const mods = [];
        if (Array.isArray(c.lean_modules)) {
          for (const m of c.lean_modules) if (m && !mods.includes(m)) mods.push(String(m));
        }
        if (c.lean_module && !mods.includes(c.lean_module)) mods.unshift(String(c.lean_module));
        if (mods.length === 0 && c.id === 'C1') mods.push('PhysProof.Validation.RawData.MicroKernel');
        for (const m of mods) {
          const bMod = domEl('button', 'btn btn-xs', `LEAN: ${m.split('.').pop()}`);
          if (m === 'PhysProof.Validation.CosmologyGravity.CosmologyDistanceBridge') {
            tip(bMod, 'lab.v2.b4_cosmo');
            bMod.dataset.tipLive = m;
          } else {
            leanMod(bMod, m);
          }
          bMod.type = 'button';
          bMod.addEventListener('click', () => onOpenSource?.(m));
          actions.appendChild(bMod);
        }

        card.append(top, title, badgeRow, tupleBar, metaGrid);
        if (actions.childNodes.length > 0) card.appendChild(actions);
        cardsGrid.appendChild(card);
      }
    }

    const campFilterTips = {
      ALL: 'lab.v2.lens_campaigns',
      VERIFIED: 'lab.v2.cu_receipt',
      E4: 'lab.quest.etier_e4',
      E5: 'lab.quest.etier_e35',
      W2: 'lab.quest.wave_matrix',
      W3: 'lab.quest.wave_matrix',
    };
    for (const [k, label] of filterDefs) {
      const b = tip(domEl('button', `lv2-chip-btn${k === campFilter ? ' active' : ''}`, label), campFilterTips[k] || 'lab.v2.lens_campaigns');
      b.type = 'button';
      b.addEventListener('click', () => {
        campFilter = k;
        for (const [fk, fb] of fBtns.entries()) fb.classList.toggle('active', fk === k);
        renderCampaignCards();
      });
      fBtns.set(k, b);
      filterBar.appendChild(b);
    }

    renderCampaignCards();
    panel.append(hdr, budgetBar, fwGrid, filterBar, cardsGrid);
    host.appendChild(panel);
  }

  // -------------------------------------------------------------------------
  // LENS 2: 4 MEASURE BRIDGES (B1-B4, consumes /lab-v2.json + /lab-campaigns.json)
  // -------------------------------------------------------------------------
  let lens2Mounted = false;
  async function mountLens2() {
    if (lens2Mounted) return;
    lens2Mounted = true;
    const host = lensPanels.get('bridges');
    host.textContent = '';

    // Try enriching with /lab-campaigns.json bridges[] (falls back cleanly to /lab-v2.json bridge_cards)
    let fullBridges = v2Doc.bridge_cards || [];
    try {
      const cDoc = await ensureCampaignsDoc();
      if (Array.isArray(cDoc?.bridges) && cDoc.bridges.length) fullBridges = cDoc.bridges;
    } catch (_) {}

    const allMerged = fullBridges.length > 0 && fullBridges.every((b) => bridgeTierMeta(b).merged);
    const panel = domEl('section', 'lv2-panel');
    const hdr = tip(domEl('div', 'lv2-panel-hdr'), 'lab.v2.lens_bridges');
    hdr.append(
      domEl('span', 'lv2-panel-title', 'LENS 2 · 4 CROSS-DOMAIN MEASURE BRIDGES (B1–B4)'),
      domEl(
        'span',
        'lv2-panel-sub',
        allMerged
          ? 'Formal etier=3 published-summary bridges verified in Lean 4'
          : 'W1 Lean bridges pending merge — illustrative float64 UI preview until etier=3 theorems land'
      )
    );

    const bridgeTabs = domEl('div', 'lv2-bridge-tabs');
    const stageHost = domEl('div', 'lv2-bridge-body');
    const bBtns = new Map();
    let activeBridge = 'B1';
    const state = {
      b1Branch: 'akn',
      b2TauBottle: 877.75,
      b2TauBeam: 887.7,
      b3Alpha1: 1.10,
      b3SpinChi: 0.68,
      b4DeltaMzp: 0.0,
    };

    const bridgeTipKeys = { B1: 'lab.v2.b1_alpha', B2: 'lab.v2.b2_ckm', B3: 'lab.v2.b3_kerr', B4: 'lab.v2.b4_cosmo' };

    function cleanBridgeTitle(b) {
      return String(b?.title || b?.id || '').replace(/9\s+Mass\s+Decades/i, '8.02 Mass / 16 Curvature Decades');
    }

    function renderActiveBridge() {
      const bMeta = fullBridges.find((b) => b.id === activeBridge) || fullBridges[0] || { id: activeBridge, title: activeBridge };
      const bm = bridgeTierMeta(bMeta);
      stageHost.textContent = '';

      // Left column: interactive chart + sliders
      const left = domEl('div', 'lv2-bridge-stage');
      // Right column: 4-tuple honesty, equations, negative control, Lean chips
      const right = domEl('div', 'lv2-bridge-stage');

      const lTop = domEl('div', 'lv2-camp-top');
      lTop.append(
        tip(domEl('span', 'lv2-camp-id', `${bMeta.id} · ${cleanBridgeTitle(bMeta)}`), bridgeTipKeys[activeBridge]),
        tip(domEl('span', 'lv2-pill lv2-st-gate', `WAVE ${bMeta.wave || 'W1'} · GATE ${bMeta.gate || 'G8'}`), 'lab.quest.go_gate')
      );
      left.appendChild(lTop);
      if (!bm.merged) {
        left.appendChild(
          tip(
            domEl(
              'div',
              'lv2-warn-box',
              `${bMeta.wave || 'W1'} · LEAN PENDING · ILLUSTRATIVE UI PREVIEW (not kernel-checked). Float64 diagnostic preview; switches to etier=3 formal bridge once ${bMeta.id} Lean theorems merge.`
            ),
            'lab.v2.lean_pending'
          )
        );
      }

      const ctrlRow = domEl('div', 'lv2-ctrl-row');
      const svgBox = tip(domEl('div', 'lv2-svg-box'), bridgeTipKeys[activeBridge] || 'lab.v2.lens_bridges');
      const metricGrid = domEl('div', 'lv2-meta-grid');
      let eqText = '';
      let metrics;

      if (activeBridge === 'B1') {
        metrics = computeBridgeMetrics('B1', { branch: state.b1Branch });
        const bAkn = tip(domEl('button', `lv2-chip-btn${state.b1Branch === 'akn' ? ' active' : ''}`, '5-LOOP BRANCH: AKN19/24'), 'lab.v2.b1_alpha');
        bAkn.type = 'button';
        bAkn.addEventListener('click', () => { state.b1Branch = 'akn'; renderActiveBridge(); });
        const bVol = tip(domEl('button', `lv2-chip-btn${state.b1Branch === 'volkov' ? ' active' : ''}`, '5-LOOP BRANCH: VOLKOV24'), 'lab.v2.b1_alpha');
        bVol.type = 'button';
        bVol.addEventListener('click', () => { state.b1Branch = 'volkov'; renderActiveBridge(); });
        ctrlRow.append(tip(domEl('span', 'lv2-pill lv2-st-neon', 'DUAL 5-LOOP QED TOGGLE'), 'lab.v2.b1_alpha'), bAkn, bVol);
        svgBox.appendChild(buildB1Svg(metrics));
        for (const [k, v, cls] of [
          ['Rb-87 vs Cs-133 RECOIL SPLIT', `${metrics.sigmaRbCs} sigma (Morel 2020 vs Parker 2018)`, 'is-crit'],
          ['AKN19/24 vs VOLKOV24 SHIFT', `${metrics.sigmaAknVolkov} sigma (dual 5-loop A_2^(10) branch)`, 'is-neon'],
          [`ACTIVE a_e (${state.b1Branch.toUpperCase()}) vs Rb / Cs`, `${metrics.sigmaAeRb} sigma vs Rb · ${metrics.sigmaAeCs} sigma vs Cs`, 'is-sorry'],
          ['QHE R_K & HYDROGEN LADDER', `${metrics.qhePrecisionPpb} · ${metrics.hydrogenLadder}`, 'is-pure'],
        ]) {
          const kv = tip(domEl('div', 'lv2-kv'), 'lab.v2.b1_alpha');
          kv.append(domEl('span', 'lv2-kv-k', k), domEl('span', `lv2-kv-v ${cls}`.trim(), v));
          metricGrid.appendChild(kv);
        }
        eqText = 'a_e(alpha) = sum_{n=1}^{5} A_2^{(2n)} (alpha/pi)^n + a_e^{had+EW}  [dual branch: AKN19/24 vs Volkov24]';
      } else if (activeBridge === 'B2') {
        metrics = computeBridgeMetrics('B2', { tauBottle: state.b2TauBottle, tauBeam: state.b2TauBeam });
        const w1 = tip(domEl('label', 'lv2-slider-wrap'), 'lab.v2.b2_ckm');
        w1.appendChild(domEl('span', 'lv2-slider-lbl', `UCN Bottle tau_n: ${state.b2TauBottle.toFixed(2)} s`));
        const s1 = document.createElement('input');
        s1.type = 'range'; s1.min = '876.0'; s1.max = '882.0'; s1.step = '0.05'; s1.value = String(state.b2TauBottle);
        s1.addEventListener('input', () => { state.b2TauBottle = Number(s1.value); renderActiveBridge(); });
        w1.appendChild(s1);

        const w2 = tip(domEl('label', 'lv2-slider-wrap'), 'lab.v2.b2_ckm');
        w2.appendChild(domEl('span', 'lv2-slider-lbl', `NIST Beam tau_n: ${state.b2TauBeam.toFixed(1)} s`));
        const s2 = document.createElement('input');
        s2.type = 'range'; s2.min = '882.0'; s2.max = '892.0'; s2.step = '0.1'; s2.value = String(state.b2TauBeam);
        s2.addEventListener('input', () => { state.b2TauBeam = Number(s2.value); renderActiveBridge(); });
        w2.appendChild(s2);

        ctrlRow.append(w1, w2);
        svgBox.appendChild(buildB2Svg(metrics));
        for (const [k, v, cls] of [
          ['BOTTLE vs BEAM TENSION', `${metrics.sigmaBottleBeam} sigma (canonical UCNtau 877.75 s vs Beam 887.7 s = 4.4-5.1 sigma)`, 'is-crit'],
          ['DELTA_R^V-FREE RATIO (BOTTLE / BEAM)', `${metrics.ratioBottle} / ${metrics.ratioBeam}`, 'is-neon'],
          ['1st-ROW CKM UNITARITY DEFICIT', `Bottle: ${metrics.deficitBottle} · Beam: ${metrics.deficitBeam}`, 'is-sorry'],
          ['WAVE 0 QUARANTINE GUARD', metrics.ln2QuarantineNote, 'is-pure'],
        ]) {
          const kv = tip(domEl('div', 'lv2-kv'), 'lab.v2.b2_ckm');
          kv.append(domEl('span', 'lv2-kv-k', k), domEl('span', `lv2-kv-v ${cls}`.trim(), v));
          metricGrid.appendChild(kv);
        }
        eqText = '2 Ft_{0+} / [f_n * tau_n * ln(2) * (1 + 3 lambda^2)] = 1 + delta_NS  (Delta_R^V cancels identically)';
      } else if (activeBridge === 'B3') {
        metrics = computeBridgeMetrics('B3', { alpha1: state.b3Alpha1, spinChi: state.b3SpinChi });
        const w1 = tip(domEl('label', 'lv2-slider-wrap'), 'lab.v2.b3_kerr');
        w1.appendChild(domEl('span', 'lv2-slider-lbl', `GRMHD alpha_1 calibration: ${state.b3Alpha1.toFixed(2)} (canonical [1.06, 1.15])`));
        const s1 = document.createElement('input');
        s1.type = 'range'; s1.min = '1.00'; s1.max = '1.22'; s1.step = '0.01'; s1.value = String(state.b3Alpha1);
        s1.addEventListener('input', () => { state.b3Alpha1 = Number(s1.value); renderActiveBridge(); });
        w1.appendChild(s1);

        const w2 = tip(domEl('label', 'lv2-slider-wrap'), 'lab.v2.b3_kerr');
        w2.appendChild(domEl('span', 'lv2-slider-lbl', `Kerr dimensionless spin chi: ${state.b3SpinChi.toFixed(2)}`));
        const s2 = document.createElement('input');
        s2.type = 'range'; s2.min = '0.00'; s2.max = '0.98'; s2.step = '0.02'; s2.value = String(state.b3SpinChi);
        s2.addEventListener('input', () => { state.b3SpinChi = Number(s2.value); renderActiveBridge(); });
        w2.appendChild(s2);

        ctrlRow.append(w1, w2);
        svgBox.appendChild(buildB3Svg(metrics));
        for (const [k, v, cls] of [
          ['MASS & CURVATURE SPAN', `${metrics.massDecades} mass decades · ${metrics.curvatureDecades} curvature decades (M^-2) · 62.7 Msun GW250114 -> 6.5e9 Msun M87*`, 'is-neon'],
          ['C2 WAVE 3 LIVE WITNESS', metrics.c2LiveSummary, 'is-pure'],
          ['LEAVER l=m=2 QNM APPROX (FLOAT64)', `M*omega_220 = ${metrics.mOmega220} · Q_220 = ${metrics.qualityQ220}`, 'is-pure'],
          ['SHADOW d_sh / (GM/c^2)', `${metrics.dShadowUnits} (d_crit=${metrics.dCritUnits} × alpha_1=${metrics.alpha1}) · ${metrics.inGrmhdBand ? 'IN [1.06, 1.15]' : 'OUTSIDE GRMHD BAND'}`, metrics.inGrmhdBand ? 'is-pure' : 'is-crit'],
        ]) {
          const kv = tip(domEl('div', 'lv2-kv'), 'lab.v2.b3_kerr');
          kv.append(domEl('span', 'lv2-kv-k', k), domEl('span', `lv2-kv-v ${cls}`.trim(), v));
          metricGrid.appendChild(kv);
        }
        eqText = 'A_Kerr(M, chi) = 8 pi (G M / c^2)^2 (1 + sqrt(1 - chi^2))  |  IAU 2015 k0 in [54.79996, 54.79997] km^2/Msun^2  |  d_sh = alpha_1 * d_crit';
      } else {
        metrics = computeBridgeMetrics('B4', { deltaMzp: state.b4DeltaMzp });
        const w1 = tip(domEl('label', 'lv2-slider-wrap'), 'lab.v2.b4_cosmo');
        w1.appendChild(domEl('span', 'lv2-slider-lbl', `Photometric Zero-Point Shift Delta M_zp: ${state.b4DeltaMzp >= 0 ? '+' : ''}${state.b4DeltaMzp.toFixed(3)} mag`));
        const s1 = document.createElement('input');
        s1.type = 'range'; s1.min = '-0.06'; s1.max = '0.06'; s1.step = '0.004'; s1.value = String(state.b4DeltaMzp);
        s1.addEventListener('input', () => { state.b4DeltaMzp = Number(s1.value); renderActiveBridge(); });
        w1.appendChild(s1);
        const btnZero = tip(domEl('button', 'lv2-chip-btn', 'RESET 0.000'), 'lab.v2.b4_cosmo');
        btnZero.type = 'button';
        btnZero.addEventListener('click', () => { state.b4DeltaMzp = 0.0; renderActiveBridge(); });
        const btnEfst = tip(domEl('button', 'lv2-chip-btn', 'EFSTATHIOU -0.036 mag'), 'lab.v2.b4_cosmo');
        btnEfst.type = 'button';
        btnEfst.addEventListener('click', () => { state.b4DeltaMzp = -0.036; renderActiveBridge(); });
        ctrlRow.append(w1, btnZero, btnEfst);
        left.appendChild(tip(domEl('div', 'lv2-warn-box', metrics.placeholderNote), 'lab.v2.b4_cosmo'));
        svgBox.appendChild(buildB4Svg(metrics));
        for (const [k, v, cls] of [
          ['C4 LDL^T (w_0, w_a) RAY CENTER', `w_0 = ${metrics.w0Center} · w_a = ${metrics.waCenter} (Delta M_zp* = ${metrics.criticalDeltaMzpStar} mag)`, 'is-neon'],
          ['CERTIFIED LDL^T d^2 TO LambdaCDM', `d^2 = ${metrics.mahalanobisD2} (${metrics.mahalanobisSigma} sigma · ${metrics.lcdmExcluded2Sig ? 'DISJOINT @ 95%' : 'INSIDE LambdaCDM 95%'})`, metrics.lcdmExcluded2Sig ? 'is-sorry' : 'is-pure'],
          ['4-SN PRIOR-REVERSAL DICHOTOMY', metrics.priorDichotomy, 'is-pure'],
          ['GATE G6 H_0 LADDER & EFSTATHIOU', `${metrics.h0Early} · ${metrics.h0Late}`, 'is-crit'],
        ]) {
          const kv = tip(domEl('div', 'lv2-kv'), 'lab.v2.b4_cosmo');
          kv.append(domEl('span', 'lv2-kv-k', k), domEl('span', `lv2-kv-v ${cls}`.trim(), v));
          metricGrid.appendChild(kv);
        }
        eqText = bm.merged
          ? 'W1+W3 LEAN PROVED (ExpansionGrowthBridge + CosmologyLDLCert): C=[[33/10000,-61/5000],[-61/5000,561/10000]], L10=-122/33, D2=3629/330000, d^2 < 6.18 across ALL Delta M in [-0.044, -0.028] mag'
          : 'PLANNED W1/W3 RATIONAL LDL^T TARGET: E(z) > 0,  d_L(z) = (1 + z)^2 d_A(z),  (x - mu)^T (L D L^T)^{-1} (x - mu) <= chi^2_crit';
      }

      left.append(ctrlRow, svgBox, metricGrid);

      // Right column: Epistemic honesty 4-tuple + formal bridge formula + negative control + Lean source chips
      right.append(
        tip(
          domEl(
            'div',
            'lv2-panel-title',
            bm.merged
              ? `FORMAL BRIDGE CONTRACT · ${bMeta.theorem_count || bMeta.theorems?.length || 0} KERNEL-PROVED THEOREMS`
              : 'PLANNED BRIDGE CONTRACT (W1 LEAN PENDING — NOT KERNEL-CHECKED)'
          ),
          'lab.v2.bridge_contract'
        ),
        tip(domEl('div', 'lv2-panel-sub', bMeta.headline || ''), bridgeTipKeys[activeBridge] || 'lab.v2.bridge_contract'),
        buildFourTupleBar(bMeta, bm),
        tip(domEl('div', 'lv2-eq-box', eqText), bridgeTipKeys[activeBridge] || 'lab.v2.lens_bridges'),
        tip(domEl('div', 'lv2-neg-box', bm.merged && metrics.provedNegativeControl ? metrics.provedNegativeControl : metrics.negativeControl), 'lab.v2.neg_control')
      );

      const modRow = domEl('div', 'lv2-tags-row');
      if (metrics.proofKey) {
        const bWasm = tip(domEl('button', 'btn btn-xs btn-verify', `VERIFY ${metrics.proofKey} (nanoda_lib)`), 'lab.quest.verify_wasm');
        bWasm.type = 'button';
        bWasm.dataset.proofKey = metrics.proofKey;
        bWasm.addEventListener('click', () => onVerifyProof?.(metrics.proofKey));
        modRow.appendChild(bWasm);
      }
      const primaryMods = Array.isArray(bMeta.lean_modules) ? bMeta.lean_modules : [];
      const seenMods = new Set();
      for (const m of primaryMods) {
        seenMods.add(m);
        const b = leanMod(domEl('button', 'btn btn-xs btn-verify', `BRIDGE LEAN: ${m.split('.').pop()}`), m);
        b.type = 'button';
        b.addEventListener('click', () => onOpenSource?.(m));
        modRow.appendChild(b);
      }
      for (const m of metrics.leanModules) {
        if (seenMods.has(m)) continue;
        seenMods.add(m);
        const b = leanMod(domEl('button', 'btn btn-xs', `RELATED LEAN: ${m.split('.').pop()}`), m);
        b.type = 'button';
        b.addEventListener('click', () => onOpenSource?.(m));
        modRow.appendChild(b);
      }
      right.appendChild(modRow);

      if (bm.merged && Array.isArray(bMeta.theorems) && bMeta.theorems.length > 0) {
        const thmRow = domEl('div', 'lv2-tags-row');
        for (const thm of bMeta.theorems) {
          const shortThm = String(thm).split('.').slice(-1)[0];
          const chip = domEl('span', 'lv2-code-chip', shortThm);
          chip.dataset.leanDecl = String(thm);
          if (primaryMods[0]) leanMod(chip, primaryMods[0], String(thm));
          thmRow.appendChild(chip);
        }
        right.appendChild(thmRow);
      }

      stageHost.append(left, right);
    }

    for (const b of fullBridges) {
      const bm = bridgeTierMeta(b);
      const btn = tip(domEl('button', `lv2-bridge-tab${b.id === activeBridge ? ' active' : ''}`), bridgeTipKeys[b.id] || 'lab.v2.lens_bridges');
      btn.type = 'button';
      btn.id = `lv2-bridge-btn-${b.id.toLowerCase()}`;
      const top = domEl('div', 'lv2-bt-top');
      top.append(domEl('span', 'lv2-bt-id', `${b.id} · ${b.wave || 'W1'}`), domEl('span', bm.cls, bm.short));
      btn.append(top, domEl('span', 'lv2-bt-title', cleanBridgeTitle(b)), domEl('span', 'lv2-bt-sub', b.headline));
      btn.addEventListener('click', () => {
        activeBridge = b.id;
        for (const [bid, elBtn] of bBtns.entries()) elBtn.classList.toggle('active', bid === b.id);
        renderActiveBridge();
      });
      bBtns.set(b.id, btn);
      bridgeTabs.appendChild(btn);
    }

    renderActiveBridge();
    panel.append(hdr, bridgeTabs, stageHost);
    host.appendChild(panel);
  }

  // -------------------------------------------------------------------------
  // LENS 3: OMNIBUS LEDGER (/lab-omnibus.json, STRICTLY LAZY ON LENS OPEN)
  // -------------------------------------------------------------------------
  let lens3Mounted = false;
  async function mountLens3() {
    if (lens3Mounted) return;
    lens3Mounted = true;
    const host = lensPanels.get('omnibus');
    host.textContent = '';
    host.appendChild(domEl('div', 'lv2-panel', 'Lazy-fetching /lab-omnibus.json (<=65 KiB gz · 414 Omnibus entries)…'));
    let doc;
    try {
      doc = await ensureOmnibusDoc();
    } catch (err) {
      host.textContent = '';
      host.appendChild(domEl('div', 'lab-err-msg', `Omnibus shard error: ${err.message || err}`));
      lens3Mounted = false;
      return;
    }

    host.textContent = '';
    const panel = domEl('section', 'lv2-panel');
    const counts = doc.counts || {};
    const hdr = tip(domEl('div', 'lv2-panel-hdr'), 'lab.v2.lens_omnibus');
    hdr.append(
      domEl(
        'span',
        'lv2-panel-title',
        `LENS 3 · OMNIBUS LEDGER (${counts.predictions ?? doc.predictions?.length ?? 0} PRED · ${counts.refutations ?? doc.refutations?.length ?? 0} REF · ${counts.bands ?? doc.bands?.length ?? 0} BANDS · ${counts.raw_discharges ?? doc.raw_discharges?.length ?? 0} E4)`
      ),
      domEl('span', 'lv2-panel-sub', 'Zero-churn padding_ratio, containment_mode & prior_regime disclosure (0 GlobalFitQuarantined)')
    );

    // Top summary + Omnibus Verdict Proportion Strip + padding histogram
    const verdictHost = domEl('div', 'lv2-verdict-viz');
    import(assetUrl('./viz_kit.js'))
      .then((vk) => {
        if (!vk) return;
        const predN = counts.predictions ?? (doc.predictions || []).length;
        const refN = counts.refutations ?? (doc.refutations || []).length;
        const bandN = counts.bands ?? (doc.bands || []).length;
        const padN = counts.padded_gt_10x ?? 0;
        const rawN = counts.raw_discharges ?? (doc.raw_discharges || []).length;
        verdictHost.replaceChildren(
          vk.buildStackedBar({
            title: 'OMNIBUS EMPIRICAL LEDGER VERDICT DISTRIBUTION',
            icon: 'lab-v2',
            rightBadge: `${predN} PREDICTIONS`,
            rightTone: 'pure',
            compact: true,
            segments: [
              { label: 'Predictions', value: predN, tone: 'pure' },
              { label: 'Padded >10×', value: padN, tone: 'sorry' },
              { label: 'Refutations', value: refN, tone: 'ax' },
              { label: 'Rival Bands', value: bandN, tone: 'live' },
              { label: 'Raw E4', value: rawN, tone: 'neon' },
            ].filter((s) => s.value > 0),
          })
        );
      })
      .catch(() => {});

    const topGrid = domEl('div', 'lv2-omn-top');
    const histBox = tip(domEl('div', 'lv2-svg-box'), 'lab.v2.padding_ratio');
    histBox.append(
      domEl('div', 'lv2-kv-k', 'PREDICTIONS PADDING_RATIO DISTRIBUTION (BOUND WIDTH / 2*SIGMA)'),
      buildPaddingHistogramSvg(doc.predictions || [])
    );

    const domBox = domEl('div', 'lv2-meta-grid');
    const prCounts = { DirectPriorFree: 0, ConditionalBranch: 0, GlobalFitQuarantined: 0 };
    const cmCounts = { strict_subset: 0, interval_overlap: 0 };
    for (const p of doc.predictions || []) {
      const k = p.prior_regime || 'DirectPriorFree';
      prCounts[k] = (prCounts[k] || 0) + 1;
      const cm = p.containment_mode || 'strict_subset';
      cmCounts[cm] = (cmCounts[cm] || 0) + 1;
    }
    for (const [k, v, cls, tk] of [
      ['PRIOR REGIME: DIRECT PRIOR-FREE', String(prCounts.DirectPriorFree), 'is-pure', 'lab.v2.prior_regime'],
      ['PRIOR REGIME: CONDITIONAL BRANCH', String(prCounts.ConditionalBranch), 'is-neon', 'lab.v2.prior_regime'],
      ['GLOBAL-FIT QUARANTINED IN REGISTRY', `${prCounts.GlobalFitQuarantined} (Gate GW0 enforces 0)`, prCounts.GlobalFitQuarantined === 0 ? 'is-pure' : 'is-crit', 'lab.v2.prior_regime'],
      ['CONTAINMENT: STRICT_SUBSET / OVERLAP', `${cmCounts.strict_subset} / ${cmCounts.interval_overlap}`, 'is-neon', 'lab.v2.containment_mode'],
    ]) {
      const kv = tip(domEl('div', 'lv2-kv'), tk);
      kv.append(domEl('span', 'lv2-kv-k', k), domEl('span', `lv2-kv-v ${cls}`.trim(), v));
      domBox.appendChild(kv);
    }
    topGrid.append(histBox, domBox);

    // Registry sub-tabs & filter controls
    let regKind = 'predictions';
    let page = 0;
    const PAGE_SIZE = 50;
    const fState = { query: '', domain: 'ALL', priorRegime: 'ALL', containmentMode: 'ALL', paddingBand: 'ALL', sortBy: 'padding_desc' };

    const subBar = domEl('div', 'lv2-filter-row');
    const regDefs = [
      ['predictions', `PREDICTIONS (${(doc.predictions || []).length})`],
      ['refutations', `REFUTATIONS (${(doc.refutations || []).length})`],
      ['bands', `BANDS (${(doc.bands || []).length})`],
      ['raw_discharges', `RAW E4 (${(doc.raw_discharges || []).length})`],
    ];
    const regBtns = new Map();

    const ctrlBar = domEl('div', 'lv2-filter-row');
    const searchIn = tip(domEl('input', 'lv2-search'), 'lab.v2.lens_omnibus');
    searchIn.type = 'search';
    searchIn.placeholder = 'Filter by experiment, theorem, module, DOI…';

    const mkSelect = (optsList, ariaLabel, tk = '') => {
      const s = tip(domEl('select', 'lv2-select'), tk);
      s.setAttribute('aria-label', ariaLabel);
      for (const [val, text] of optsList) {
        const o = document.createElement('option');
        o.value = val;
        o.textContent = text;
        s.appendChild(o);
      }
      return s;
    };

    const domains = Array.from(new Set([
      ...(doc.predictions || []).map((r) => r.dom),
      ...(doc.refutations || []).map((r) => r.dom),
      ...(doc.bands || []).map((r) => r.dom),
    ].filter(Boolean))).sort();

    const selDom = mkSelect([['ALL', 'Domain: ALL'], ...domains.map((d) => [d, d])], 'Filter by physics domain', 'lab.v2.lens_omnibus');
    const selPr = mkSelect([
      ['ALL', 'PriorRegime: ALL'],
      ['DirectPriorFree', 'DirectPriorFree'],
      ['ConditionalBranch', 'ConditionalBranch'],
    ], 'Filter by prior_regime', 'lab.v2.prior_regime');
    const selCm = mkSelect([
      ['ALL', 'Containment: ALL'],
      ['strict_subset', 'strict_subset'],
      ['interval_overlap', 'interval_overlap'],
    ], 'Filter by containment_mode', 'lab.v2.containment_mode');
    const selPad = mkSelect([
      ['ALL', 'Padding: ALL'],
      ['gt10', 'Padded >10x'],
      ['wide', 'Wide >100x'],
      ['padded', 'Padded 10-100x'],
      ['moderate', 'Moderate 2-10x'],
      ['tight', 'Tight <=2x'],
      ['na', 'Exact / N/A'],
    ], 'Filter by padding_ratio', 'lab.v2.padding_ratio');
    const selSort = mkSelect([
      ['padding_desc', 'Sort: padding_ratio desc'],
      ['padding_asc', 'Sort: padding_ratio asc'],
      ['year_desc', 'Sort: year desc'],
      ['domain', 'Sort: domain A-Z'],
      ['id', 'Sort: ID A-Z'],
    ], 'Sort Omnibus rows', 'lab.v2.padding_ratio');

    ctrlBar.append(searchIn, selDom, selPr, selCm, selPad, selSort);

    const tblWrap = domEl('div', 'lv2-tbl-wrap');
    const pager = tip(domEl('div', 'lv2-pager'), 'lab.v2.pager');

    function renderTable() {
      const srcRows = Array.isArray(doc[regKind]) ? doc[regKind] : [];
      const isPred = regKind === 'predictions';
      const isBand = regKind === 'bands';
      const isRef = regKind === 'refutations';
      const isRaw = regKind === 'raw_discharges';

      selPr.disabled = !isPred;
      selCm.disabled = !(isPred || isBand);
      selPad.disabled = !(isPred || isBand);

      const filtered = isRaw
        ? srcRows
        : filterOmnibusRows(srcRows, {
            query: fState.query,
            domain: fState.domain,
            priorRegime: isPred ? fState.priorRegime : 'ALL',
            containmentMode: isPred || isBand ? fState.containmentMode : 'ALL',
            paddingBand: isPred || isBand ? fState.paddingBand : 'ALL',
            sortBy: fState.sortBy,
          });

      const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
      if (page >= totalPages) page = totalPages - 1;
      const start = page * PAGE_SIZE;
      const slice = filtered.slice(start, start + PAGE_SIZE);

      const tbl = domEl('table', 'lv2-tbl');
      const thead = document.createElement('thead');
      const htr = document.createElement('tr');
      const headers = isRaw
        ? ['E4 DISCHARGE ID', 'TIER / CAUSAL', 'TRIALS', 'FIXED p / VILLE p', 'KERNEL SCOPE', 'OFF-KERNEL SCOPE']
        : isRef
          ? ['DATUM / THEOREM', 'DOMAIN', 'MEASUREMENT', 'REFUTED RIVAL BAND']
          : isBand
            ? ['DATUM / THEOREM', 'DOMAIN', 'MEASUREMENT', 'PAPER BAND', 'CONTAINMENT', 'PADDING RATIO']
            : ['EXPERIMENT / THEOREM', 'DOMAIN', 'MEASUREMENT', 'THEORETICAL BOUND', 'CONTAINMENT', 'PADDING RATIO', 'PRIOR REGIME'];
      const thTipMap = {
        'CONTAINMENT': 'lab.v2.containment_mode',
        'PADDING RATIO': 'lab.v2.padding_ratio',
        'PRIOR REGIME': 'lab.v2.prior_regime',
        'KERNEL SCOPE': 'lab.quest.kernel_scope',
        'OFF-KERNEL SCOPE': 'lab.quest.kernel_scope',
        'TIER / CAUSAL': 'lab.quest.causal',
        'REFUTED RIVAL BAND': 'lab.v2.omnibus_refutations',
        'PAPER BAND': 'lab.v2.omnibus_bands',
        'THEORETICAL BOUND': 'lab.v2.lens_omnibus',
      };
      for (const h of headers) htr.appendChild(tip(domEl('th', '', h), thTipMap[h] || 'lab.v2.lens_omnibus'));
      thead.appendChild(htr);

      const tbody = document.createElement('tbody');
      if (slice.length === 0) {
        const tr = document.createElement('tr');
        const td = domEl('td', '', 'No Omnibus records match the current filter.');
        td.colSpan = headers.length;
        tr.appendChild(td);
        tbody.appendChild(tr);
      } else {
        for (const r of slice) {
          const tr = document.createElement('tr');
          if (isRaw) {
            const c0 = document.createElement('td');
            const modSub = domEl('span', 'lv2-exp-sub', r.module || '');
            if (r.module) leanMod(modSub, r.module);
            c0.append(tip(domEl('span', 'lv2-exp-name', r.id), 'lab.quest.etier_e4'), modSub);
            const c1 = document.createElement('td');
            const em = etierV2Meta(r.etier);
            c1.append(tip(domEl('span', em.cls, em.short), em.tipKey), tip(domEl('span', 'lv2-exp-sub', r.causal_status || 'RetrospectiveCanonical'), 'lab.quest.causal'));
            const c2 = domEl('td', 'num', r.n_trials !== null && r.n_trials !== undefined ? `n=${r.n_trials}` : '—');
            const c3 = domEl('td', 'num', `p<=${r.fixed_horizon_p_bound ?? '—'} / Ville<=${r.anytime_ville_p_bound ?? '—'}`);
            const c4 = domEl('td', '', r.kernel_scope || '—');
            const c5 = domEl('td', '', r.off_kernel_scope || 'None');
            tr.append(c0, c1, c2, c3, c4, c5);
          } else {
            const c0 = document.createElement('td');
            const nameEl = domEl('span', 'lv2-exp-name', r.name || r.id || r.datum || '—');
            const subEl = domEl('span', 'lv2-exp-sub', `${r.thm || ''}${r.yr ? ` (${r.yr})` : ''}`);
            if (r.mod) {
              leanMod(nameEl, r.mod, r.thm ? `${r.mod}.${r.thm}` : '');
              leanMod(subEl, r.mod, r.thm ? `${r.mod}.${r.thm}` : '');
              nameEl.addEventListener('click', () => onOpenSource?.(r.mod));
            }
            c0.append(nameEl, subEl);
            const cDom = domEl('td', '', r.dom || 'CoreValidation');
            const measStr = r.val !== null && r.val !== undefined
              ? `${fmtNumVal(r.val)}${r.unc ? ` +/- ${fmtNumVal(r.unc)}` : ''}`
              : '—';
            const cMeas = domEl('td', 'num', measStr);

            if (isRef) {
              const cRiv = domEl('td', 'num', fmtBound(r.rk, r.rlo, r.rhi));
              tr.append(c0, cDom, cMeas, cRiv);
            } else {
              const cBnd = domEl('td', 'num', fmtBound(r.bk, r.blo, r.bhi));
              const cCm = document.createElement('td');
              const cmVal = r.containment_mode || 'strict_subset';
              cCm.appendChild(
                tip(
                  domEl('span', cmVal === 'interval_overlap' ? 'lv2-pill lv2-st-warn' : 'lv2-pill lv2-st-e4', cmVal),
                  'lab.v2.containment_mode'
                )
              );
              const cPad = document.createElement('td');
              const pm = classifyPaddingBand(r.padding_ratio);
              cPad.appendChild(tip(domEl('span', pm.cls, pm.label), 'lab.v2.padding_ratio'));
              tr.append(c0, cDom, cMeas, cBnd, cCm, cPad);
              if (isPred) {
                const cPr = document.createElement('td');
                const prVal = r.prior_regime || 'DirectPriorFree';
                cPr.appendChild(
                  tip(
                    domEl('span', prVal === 'ConditionalBranch' ? 'lv2-pill lv2-st-cond' : 'lv2-pill lv2-st-e4', prVal),
                    'lab.v2.prior_regime'
                  )
                );
                tr.appendChild(cPr);
              }
            }
          }
          tbody.appendChild(tr);
        }
      }
      tbl.append(thead, tbody);
      tblWrap.replaceChildren(tbl);

      pager.textContent = '';
      const info = domEl(
        'span',
        '',
        `Showing ${filtered.length ? start + 1 : 0}-${Math.min(filtered.length, start + PAGE_SIZE)} of ${filtered.length} matching records (${srcRows.length} total in ${regKind})`
      );
      const navBtns = domEl('div', 'lv2-actions');
      const bPrev = domEl('button', 'btn btn-xs', 'PREV');
      bPrev.type = 'button';
      bPrev.disabled = page <= 0;
      bPrev.addEventListener('click', () => { page = Math.max(0, page - 1); renderTable(); });
      const bNext = domEl('button', 'btn btn-xs', 'NEXT');
      bNext.type = 'button';
      bNext.disabled = page >= totalPages - 1;
      bNext.addEventListener('click', () => { page = Math.min(totalPages - 1, page + 1); renderTable(); });
      navBtns.append(bPrev, domEl('span', 'lv2-pill lv2-st-muted', `PAGE ${page + 1}/${totalPages}`), bNext);
      pager.append(info, navBtns);
    }

    const regTipMap = {
      predictions: 'lab.v2.lens_omnibus',
      refutations: 'lab.v2.omnibus_refutations',
      bands: 'lab.v2.omnibus_bands',
      raw_discharges: 'lab.quest.etier_e4',
    };
    for (const [k, label] of regDefs) {
      const b = tip(domEl('button', `lv2-chip-btn${k === regKind ? ' active' : ''}`, label), regTipMap[k] || 'lab.v2.lens_omnibus');
      b.type = 'button';
      b.addEventListener('click', () => {
        regKind = k;
        page = 0;
        for (const [rk, rb] of regBtns.entries()) rb.classList.toggle('active', rk === k);
        renderTable();
      });
      regBtns.set(k, b);
      subBar.appendChild(b);
    }

    searchIn.addEventListener('input', () => { fState.query = searchIn.value; page = 0; renderTable(); });
    selDom.addEventListener('change', () => { fState.domain = selDom.value; page = 0; renderTable(); });
    selPr.addEventListener('change', () => { fState.priorRegime = selPr.value; page = 0; renderTable(); });
    selCm.addEventListener('change', () => { fState.containmentMode = selCm.value; page = 0; renderTable(); });
    selPad.addEventListener('change', () => { fState.paddingBand = selPad.value; page = 0; renderTable(); });
    selSort.addEventListener('change', () => { fState.sortBy = selSort.value; page = 0; renderTable(); });

    renderTable();
    panel.append(hdr, verdictHost, topGrid, subBar, ctrlBar, tblWrap, pager);
    host.appendChild(panel);
  }

  // -------------------------------------------------------------------------
  // LENS 4: FOUNDATIONAL MICRO-LABS (Preserves Labs 1-7 + #lab/pi + #lab/zeta)
  // -------------------------------------------------------------------------
  let lens4Mounted = false;
  function mountLens4() {
    if (lens4Mounted) return;
    lens4Mounted = true;
    const host = lensPanels.get('micro_labs');
    host.textContent = '';

    const panel = domEl('section', 'lv2-panel');
    const hdr = tip(domEl('div', 'lv2-panel-hdr'), 'lab.v2.lens_microlabs');
    hdr.append(
      domEl('span', 'lv2-panel-title', 'LENS 4 · FOUNDATIONAL MICRO-LABS & SPECIALIST COCKPITS'),
      domEl('span', 'lv2-panel-sub', '100% preserved alongside #lab v2 — 1-click launch into Labs 1–7, #lab/pi & #lab/zeta')
    );

    const microGrid = domEl('div', 'lv2-micro-grid');
    const labs = [
      {
        tab: 'bell', badge: 'LAB 1 · E4 RAW-DATA', cls: 'is-pure',
        title: 'Hensen 2015 Loophole-Free Bell Test',
        desc: 'Client-RAM >=2.60 GB File.slice() WebCrypto SHA-256 Merkle streaming verifier, 3-state Causal Firewall, and 1-click nanoda_lib Wasm verification (768 cone decls, pure CIC₀ / 0 axioms).',
        btn: 'OPEN HENSEN 2015 BELL LAB ->',
      },
      {
        tab: 'landauer', badge: 'LAB 2 · PP-0027 · B3+E3', cls: 'is-pure',
        title: 'Landauer Bit-Erasure Calorimeter',
        desc: 'Interactive thermodynamic floor E_min = N * k_B T ln 2 versus SKY130 CMOS dissipation and Bérut 2012 / Jun 2014 optical-trap calorimeters.',
        btn: 'OPEN LANDAUER CALORIMETER ->',
      },
      {
        tab: 'crypto', badge: 'LAB 3 · PP-0028 · ITS', cls: '',
        title: 'Wegman-Carter ITS MAC61 over F_{2^61-1}',
        desc: 'Unconditional information-theoretic forgery bound eps <= 1/(2^61-1) proved P=NP-invariant in both Lean 4 and PhysProof-SoC RTL.',
        btn: 'OPEN ITS MAC61 LAB ->',
      },
      {
        tab: 'spectral', badge: 'LAB 4 · PP-0016 / PP-0032', cls: '',
        title: 'Symplectic Shadow & Spectral Gap',
        desc: 'Exact Störmer-Verlet modified shadow Hamiltonian stability (h < 2) vs explicit Euler blowup, paired with Hastings exponential correlation length.',
        btn: 'OPEN SHADOW & SPECTRAL LAB ->',
      },
      {
        tab: 'pi', badge: 'LAB 5 · #lab/pi · 3-RUNG', cls: 'is-pillar',
        title: 'The pi Lab · Normality & BBP',
        desc: 'Bare-metal Rust Wasm BBP hex spigot, Bailey-Crandall dynamical shadow workbench, 9 nanoda_lib Wasm closures, and append-only research notebook.',
        btn: 'OPEN #LAB/PI ->',
      },
      {
        tab: 'zeta', badge: 'LAB 7 · #lab/zeta · CC0', cls: 'is-sorry',
        title: 'The Zeta, Quantum Chaos & Entanglement Lab',
        desc: '1D Fermion Slater DPP vs Dyson sine-kernel sweep, Procrustean 2-qubit SLOCC filter, Strogatz 7-perspective atlas, and 6-gate RH/ERH scorecard.',
        btn: 'OPEN #LAB/ZETA ->',
      },
    ];
    const microTipMap = {
      bell: 'lab.bell.p_binom',
      landauer: 'lab.landauer.emin',
      crypto: 'lab.crypto.tag',
      spectral: 'lab.spectral.shadow',
      pi: 'lab.pi.charter',
      zeta: 'lab.zeta.charter',
    };
    for (const item of labs) {
      const card = tip(domEl('article', `lv2-micro-card ${item.cls}`.trim()), microTipMap[item.tab] || 'lab.v2.lens_microlabs');
      card.append(
        domEl('span', 'lv2-pill lv2-st-neon', item.badge),
        domEl('h3', 'lv2-micro-title', item.title),
        domEl('p', 'lv2-micro-desc', item.desc)
      );
      const b = domEl('button', 'btn btn-xs btn-verify', item.btn);
      b.type = 'button';
      b.addEventListener('click', () => onSwitchLabTab?.(item.tab));
      card.appendChild(b);
      microGrid.appendChild(card);
    }

    // Verified Metal Layer-0 Hardware Conformance & QF_ABV Lab Card
    const vmCard = tip(domEl('article', 'lv2-micro-card is-pure'), 'lab.v2.lens_microlabs');
    vmCard.append(
      domEl('span', 'lv2-pill lv2-st-e4', 'VERIFIED METAL · DUAL-ISA · 10k/10k vs Z3'),
      domEl('h3', 'lv2-micro-title', 'Trace2FSM (.hcd) & metal-smt QF_ABV Hardware Lab'),
      domEl(
        'p',
        'lv2-micro-desc',
        'U3 verified 10,000/10,000 metal-smt vs Z3 5.5.0 QF_ABV agreements (0 disagreements, 3,754/3,754 LRAT / 61.1M steps), 30,000 Trace2FSM walks across VirtioNet/NvmeQueue/AppleDcpDart (0 mismatches, 5/5 killed mutants), Dual-ISA RV64GC + AArch64 EL2 Stage-0 VCG, and Browser Wasm Proof #103 (Lrat0).'
      )
    );
    const vmBtns = domEl('div', 'lv2-actions');
    const bVmLrat = leanMod(domEl('button', 'btn btn-xs btn-verify', 'INSPECT Lrat0.lean (CIC₀)'), 'PhysProofSoC.Lrat0');
    bVmLrat.type = 'button';
    bVmLrat.addEventListener('click', () =>
      onOpenSource?.('silicon/PhysProofSoC/Lrat0.lean', { repo: 'system', title: 'PhysProofSoC.Lrat0' })
    );
    const bVmDr = tip(domEl('button', 'btn btn-xs', 'READ DR-20261217-28F2'), 'lab.v2.vm_dr');
    bVmDr.type = 'button';
    bVmDr.addEventListener('click', () =>
      onOpenSource?.('docs/research/DR-20261217-28F2_tri_ultra_surplus_compute_physproof_verified_metal.md', {
        repo: 'forge',
        title: 'DR-20261217-28F2',
      })
    );
    const aVmSite = tip(domEl('a', 'btn btn-xs', 'OPEN #SOC SILICON & METAL →'), 'lab.v2.metal_site');
    aVmSite.href = '#soc';
    vmBtns.append(bVmLrat, bVmDr, aVmSite);
    vmCard.appendChild(vmBtns);
    microGrid.appendChild(vmCard);

    // Shard byte-budget & provenance manifest card
    const provHdr = tip(domEl('div', 'lv2-panel-title', '3-SHARD PROVENANCE & COLD-BOOT INVARIANTS'), 'lab.v2.architecture');
    const provGrid = domEl('div', 'lv2-meta-grid');
    const sh = v2Doc.shards || {};
    const pr = v2Doc.provenance || {};
    for (const [k, v, cls] of [
      ['/lab-omnibus.json', `${fmtBytes(sh.lab_omnibus?.gz_bytes)} gz / ${fmtBytes(sh.lab_omnibus?.raw_bytes)} raw (cap <=65 KiB gz)`, 'is-pure'],
      ['/lab-campaigns.json', `${fmtBytes(sh.lab_campaigns?.gz_bytes)} gz / ${fmtBytes(sh.lab_campaigns?.raw_bytes)} raw (cap <=25 KiB gz)`, 'is-pure'],
      ['COLD-BOOT & PPLG v3 DRIFT', `cold_boot_delta=${pr.cold_boot_delta_bytes ?? 0} B · pplg_v3_abi_drift=${pr.pplg_v3_abi_drift_bytes ?? 0} B`, 'is-neon'],
      ['ZERO BUNDLED RAW DATA', `zero_bundled_raw_data=${String(Boolean(pr.zero_bundled_raw_data ?? true))} · PhysProof SHA ${(v2Doc.physproof_sha || '').slice(0, 12)}`, 'is-pure'],
    ]) {
      const kv = tip(domEl('div', 'lv2-kv'), 'lab.v2.architecture');
      kv.append(domEl('span', 'lv2-kv-k', k), domEl('span', `lv2-kv-v ${cls}`.trim(), v));
      provGrid.appendChild(kv);
    }

    panel.append(hdr, microGrid, provHdr, provGrid);
    host.appendChild(panel);
  }

  // -------------------------------------------------------------------------
  // LENS 5: EXPEDITION & COLAB GPU TELEMETRY (#lab/quest + /lab-quest.json)
  // -------------------------------------------------------------------------
  let lens5Mounted = false;
  async function mountLens5() {
    if (lens5Mounted) return;
    lens5Mounted = true;
    const host = lensPanels.get('telemetry');
    host.textContent = '';
    host.appendChild(domEl('div', 'lv2-panel', 'Fetching live /lab-quest.json expedition telemetry…'));
    let qDoc;
    try {
      qDoc = await ensureQuestDoc();
    } catch (err) {
      host.textContent = '';
      host.appendChild(domEl('div', 'lab-err-msg', `Expedition telemetry error: ${err.message || err}`));
      lens5Mounted = false;
      return;
    }

    host.textContent = '';
    const panel = domEl('section', 'lv2-panel');
    const hdr = tip(domEl('div', 'lv2-panel-hdr'), 'lab.v2.lens_telemetry');
    hdr.append(
      domEl('span', 'lv2-panel-title', 'LENS 5 · EXPEDITION & COLAB GPU TELEMETRY (#lab/quest · room=lab)'),
      domEl('span', 'lv2-panel-sub', 'Forever append-only manifest & WebSocket feed — launch full cockpit for live WS ticker & browser verification')
    );

    const cu = qDoc.cu_budget || {};
    const spent = Number(cu.spent_cu ?? 0);
    const cap = Number(cu.cap_cu ?? cu.program_cap_cu ?? 40);
    const kpiRow = domEl('div', 'lv2-kpi-grid');
    const cuCell = tip(domEl('div', 'lv2-kpi'), 'lab.quest.cu_meter');
    cuCell.append(
      domEl('span', 'lv2-kpi-k', 'LANE-B CU SPEND'),
      domEl('span', 'lv2-kpi-v is-neon', `${spent.toFixed(2)} / ${cap.toFixed(1)} CU`),
      buildCuBarSvg(spent, cap),
      domEl('span', 'lv2-kpi-s', `Reserve floor >= ${Number(cu.reserve_floor_cu ?? 3500).toLocaleString('en-US')} CU`)
    );
    kpiRow.appendChild(cuCell);

    for (const [k, v, s, cls, tk] of [
      ['THINGS SOLVED', String((qDoc.solved || []).length), 'Kernel-verified breakthroughs', 'is-pure', 'lab.quest.solved_kpi'],
      ['BLOCKERS BROKEN', String((qDoc.blockers || []).length), 'Diagnosed & bypassed honestly', 'is-sorry', 'lab.quest.blocker_card'],
      ['EMPIRICAL WALL', String((qDoc.discoveries || []).length), 'Cross-measure tensions & bounds', 'is-live', 'lab.quest.tension_wall'],
      ['APPEND-ONLY LOG', `${(qDoc.entries || []).length} dispatches`, 'Zero truncation · room=lab', 'is-neon', 'lab.quest.live_kpi'],
    ]) {
      const c = tip(domEl('div', 'lv2-kpi'), tk);
      c.append(domEl('span', 'lv2-kpi-k', k), domEl('span', `lv2-kpi-v ${cls}`.trim(), v), domEl('span', 'lv2-kpi-s', s));
      kpiRow.appendChild(c);
    }

    const waveGrid = domEl('div', 'lv2-tel-waves');
    for (const w of qDoc.waves || []) {
      const st = String(w.status || '').toUpperCase();
      const wCls = st.includes('DONE') ? 'is-done' : st.includes('ACTIVE') ? 'is-active' : '';
      const wBud = w.cu_budget ?? w.budget_cu;
      const wSpent = Number(w.cu_spent ?? 0);
      const card = tip(domEl('div', `lv2-tel-wave ${wCls}`.trim()), 'lab.quest.go_gate');
      card.append(
        domEl('span', 'lv2-camp-id', `${w.id} · ${st || 'QUEUED'}`),
        domEl('span', 'lv2-bt-title', w.name || w.title || w.id),
        domEl('span', 'lv2-bt-sub', `Gate ${w.gate || '—'} · ${wSpent.toFixed(2)} / ${wBud !== undefined ? Number(wBud).toFixed(2) : '—'} CU`)
      );
      waveGrid.appendChild(card);
    }

    const ctaRow = domEl('div', 'lv2-actions');
    const bFull = tip(domEl('button', 'btn btn-verify', 'OPEN FULL #LAB/QUEST COCKPIT (LIVE room=lab WS & CARDS) ->'), 'lab.v2.lens_telemetry');
    bFull.type = 'button';
    bFull.addEventListener('click', () => onSwitchLabTab?.('quest'));
    const bSweep = tip(domEl('button', 'btn btn-verify', 'OPEN #LAB/SWEEP LIVE GPU OBSERVATORY ->'), 'lab.sweep.epistemic');
    bSweep.type = 'button';
    bSweep.addEventListener('click', () => onSwitchLabTab?.('sweep'));
    const bIdx = tip(domEl('button', 'btn btn-xs', 'OPEN VALIDATION IN #INDEX'), 'lab.v2.lens_omnibus');
    bIdx.type = 'button';
    bIdx.addEventListener('click', () => onOpenInIndex?.('PhysProof.Validation'));
    ctaRow.append(bFull, bSweep, bIdx, tip(domEl('span', 'lv2-pill lv2-st-e4', `Ed25519 pubkey ${ENGINE_ATTEST_PUBKEY_PREFIX}…`), 'lab.v2.cu_receipt'));

    // Tri-Ultra (3x Ultra-20x) + Dual-Host Native Extreme + PT Protopia Coordinated Compute Pool
    const triHdr = tip(
      domEl(
        'div',
        'lv2-panel-title',
        'TRI-ULTRA (3× ULTRA-20X) + DUAL-HOST NATIVE EXTREME + PT PROTOPIA FLEET GOVERNANCE (DR-20261217-28F2)'
      ),
      'lab.v2.tri_ultra'
    );
    const triGrid = domEl('div', 'lv2-meta-grid');
    for (const [k, v, cls] of [
      ['3× COLAB AI ULTRA TREASURY', '9,988+ CU banked (7,500 CU/mo) · 00:30 --execute overnight sidecar live-tested (CEGIS crypto + Acrobot/Toffoli3Q)', 'is-pure'],
      ['112 BROWSER WASM PROOFS (#104–#112)', '7/7 E4 raw-data (#105–#108) · CartPole4D (#104) · RV64 TV (#109) · Quadrotor6D (#110) · Symplectic (#111) · 2-Qubit (#112)', 'is-pure'],
      ['BARE-METAL QEMU FLIGHT & QTEST BBC', 'vm-stage0-flight (CartPole & Quadrotor V->0, bypass diverges 419.7x) · 5/5 real QEMU devices (1.31M qtest cmds, 7,389 DMA)', 'is-neon'],
      ['GATE-0 & 5/5 GREEN CI', 'PhysProof Gate 12b 398-file CI green · 223/223 forge tests · 84/84 guard mutants · 3-ISA CEGIS crypto (-17% to -50%)', 'is-pure'],
    ]) {
      const kv = tip(domEl('div', 'lv2-kv'), 'lab.quest.cu_meter');
      kv.append(domEl('span', 'lv2-kv-k', k), domEl('span', `lv2-kv-v ${cls}`.trim(), v));
      triGrid.appendChild(kv);
    }
    const triActions = domEl('div', 'lv2-actions');
    const bTriL2P2 = tip(domEl('button', 'btn btn-xs btn-verify', 'LANE 2 PHASE 2: 568-OBS FP64 + v4.37'), 'lab.v2.tri_lane2');
    bTriL2P2.type = 'button';
    bTriL2P2.addEventListener('click', () =>
      onOpenSource?.('docs/research/lane2_phase2_fp64_class_smelli_and_v437_receipt.md', {
        repo: 'forge',
        title: 'Lane 2 Phase 2: 568-Obs FP64 smelli + CLASS & v4.37 Sandbox',
      })
    );
    const bTriL1P2 = tip(domEl('button', 'btn btn-xs btn-verify', 'LANE 1 PHASE 2: 6D / 2-QUBIT'), 'lab.v2.tri_lane1');
    bTriL1P2.type = 'button';
    bTriL1P2.addEventListener('click', () =>
      onOpenSource?.('docs/research/lane1_phase2_6d_symplectic_quantum_receipt.md', {
        repo: 'forge',
        title: 'Lane 1 Phase 2: 6D Quadrotor, Symplectic & 2-Qubit Lindblad',
      })
    );
    const bTriL3P2 = tip(domEl('button', 'btn btn-xs btn-verify', 'CNL-BC75: METAL CONSOLIDATION'), 'lab.v2.tri_lane3');
    bTriL3P2.type = 'button';
    bTriL3P2.addEventListener('click', () =>
      onOpenSource?.('docs/council/CNL-20261220-BC75_verified_metal_consolidation.md', {
        repo: 'system',
        title: 'CNL-20261220-BC75 Bare-Metal Consolidation Council',
      })
    );
    const bTriStorz = tip(domEl('button', 'btn btn-xs', 'VERIFY #108 (STORZ BELL)'), 'lab.quest.verify_wasm');
    bTriStorz.dataset.tipLive = 'storz_superconducting_bell_e4 · E4 raw superconducting Bell closure';
    bTriStorz.type = 'button';
    bTriStorz.addEventListener('click', () => onVerifyProof?.('storz_superconducting_bell_e4'));
    const aTriVm = tip(domEl('a', 'btn btn-xs', 'SILICON & METAL (#SOC) →'), 'lab.v2.metal_site');
    aTriVm.href = '#soc';
    triActions.append(bTriL2P2, bTriL1P2, bTriL3P2, bTriStorz, aTriVm);

    panel.append(hdr, kpiRow, waveGrid, ctaRow, triHdr, triGrid, triActions);
    host.appendChild(panel);
  }

  function setLens(lensId, notify = true) {
    const target = lensBtns.has(lensId) ? lensId : 'campaigns';
    activeLens = target;
    for (const [id, btn] of lensBtns.entries()) {
      const on = id === target;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    }
    for (const [id, p] of lensPanels.entries()) {
      p.hidden = id !== target;
    }
    if (target === 'campaigns') mountLens1();
    else if (target === 'bridges') mountLens2();
    else if (target === 'omnibus') mountLens3();
    else if (target === 'micro_labs') mountLens4();
    else if (target === 'telemetry') mountLens5();
    if (notify && typeof onLensChange === 'function') onLensChange(target);
  }

  setLens(activeLens, false);

  return {
    setLens(lensId) {
      setLens(lensId, false);
    },
    getLens() {
      return activeLens;
    },
    destroy() {
      wrap.textContent = '';
    },
  };
}
