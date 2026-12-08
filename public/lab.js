// PhysProof Live — Lazy-Loaded Track 3 v1 Raw-Data Experimental Verification Cockpit (#lab)
// Zero cold-boot bytes on / · Zero DO RPCs · Zero /lab.wasm · Zero 4TU bytes on R2/Git · Strict CSP.

const SVG_NS = 'http://www.w3.org/2000/svg';
const ASSET_V = (() => {
  try {
    return new URL(import.meta.url).searchParams.get('v') || '';
  } catch {
    return '';
  }
})();
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);

export const CAUSAL_STATUS = Object.freeze({
  RETROSPECTIVE: 'RetrospectiveCanonical',
  SANDBOX_INVALID: 'PostHocSandboxInvalid',
  PROSPECTIVE: 'ProspectivePreCommitted',
});

export const PUBLISHED_FIG4A = Object.freeze([
  Object.freeze({ a: 0, b: 0, label: '(0,0)', same: 46, diff: 7, wins: 46, losses: 7, total: 53 }),
  Object.freeze({ a: 0, b: 1, label: '(0,1)', same: 63, diff: 16, wins: 63, losses: 16, total: 79 }),
  Object.freeze({ a: 1, b: 0, label: '(1,0)', same: 46, diff: 16, wins: 46, losses: 16, total: 62 }),
  Object.freeze({ a: 1, b: 1, label: '(1,1)', same: 10, diff: 41, wins: 41, losses: 10, total: 51 }),
]);

export const DEFAULT_HERALDING_SPEC = Object.freeze({
  ch0_w1_lo: 5426350,
  ch0_w1_hi: 5478800,
  ch1_w1_lo: 5425700,
  ch1_w1_hi: 5478150,
  window_separation_ps: 250000,
  invalid_marker_min_syncs: 250,
  readout_lo_ns: 10620,
  readout_hi_ns: 14320,
});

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

/**
 * Exact BigInt setting-conditional admissibility check matching MicroKernel.lean:
 * For symmetric (winNum/den, lossNum/den), IsSettingMarginalBalanced holds automatically
 * and worst-case LHV expected wealth over all 10 tau-biased setting corners x 16 LHV vertices
 * is xi_ub * (winNum/den) + (1 - xi_ub) * (lossNum/den) <= 1, where
 * xi_ub = (3*D^2 + 12*(t*D + t^2)) / (4*D^2) <= 300013 / 400000 for tau = 108/10^7.
 */
export function checkSettingConditionalAdmissible(
  winNum,
  lossNum,
  den = 1024,
  xiNum = 300013,
  xiDen = 400000
) {
  const wN = BigInt(Math.max(0, Math.round(winNum)));
  const lN = BigInt(Math.max(0, Math.round(lossNum)));
  const d = BigInt(Math.max(1, Math.round(den)));
  const xN = BigInt(Math.max(0, Math.round(xiNum)));
  const xD = BigInt(Math.max(1, Math.round(xiDen)));
  const lhs = xN * wN + (xD - xN) * lN;
  const rhs = xD * d;
  const maxExpectedWealth = Number(lhs) / Number(rhs);
  return {
    admissible: lhs <= rhs && wN >= 0n && lN >= 0n,
    maxExpectedWealth,
    margin: 1 - maxExpectedWealth,
  };
}

/**
 * Compute finite-sample Ville wealth and anytime-valid p-value for a symmetric setting-conditional bet.
 */
export function computeSymmetricVille(kWins, kLosses, winNum, lossNum, den = 1024) {
  const w = winNum / den;
  const l = lossNum / den;
  if (w <= 0 || l <= 0) {
    return { wealth: 0, pVille: 1.0 };
  }
  const logW = kWins * Math.log(w) + kLosses * Math.log(l);
  const wealth = Math.exp(logW);
  const pVille = wealth > 1 ? 1 / wealth : 1.0;
  return { wealth, pVille };
}

/**
 * Compute lowercase hex SHA-256 of an ArrayBuffer / Uint8Array strictly in client RAM.
 */
export async function sha256Hex(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Pure standards-compliant ZIP reader using native DecompressionStream('deflate-raw').
 * Zero external libraries, strict CSP compatible, runs 100% in browser RAM or Node 22.
 */
export async function parseZipAndExtractEntry(arrayBuffer, entrySuffix = 'bell_open_data.txt') {
  const u8 = arrayBuffer instanceof Uint8Array ? arrayBuffer : new Uint8Array(arrayBuffer);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (u8.byteLength < 22) {
    throw new Error('Archive too small to be a valid ZIP file');
  }

  // Locate End of Central Directory (EOCD signature 0x06054b50)
  const minOffset = Math.max(0, u8.byteLength - 65557);
  let eocdOff = -1;
  for (let i = u8.byteLength - 22; i >= minOffset; i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocdOff = i;
      break;
    }
  }
  if (eocdOff < 0) {
    throw new Error('ZIP End-of-Central-Directory record not found');
  }

  const cdEntries = dv.getUint16(eocdOff + 10, true);
  const cdOffset = dv.getUint32(eocdOff + 16, true);
  const dec = new TextDecoder('utf-8');

  let pos = cdOffset;
  let match = null;
  for (let i = 0; i < cdEntries; i++) {
    if (pos + 46 > u8.byteLength || dv.getUint32(pos, true) !== 0x02014b50) {
      throw new Error('Malformed ZIP Central Directory header');
    }
    const method = dv.getUint16(pos + 10, true);
    const compSize = dv.getUint32(pos + 20, true);
    const uncompSize = dv.getUint32(pos + 24, true);
    const nameLen = dv.getUint16(pos + 28, true);
    const extraLen = dv.getUint16(pos + 30, true);
    const commentLen = dv.getUint16(pos + 32, true);
    const localHeaderOff = dv.getUint32(pos + 42, true);
    const name = dec.decode(u8.subarray(pos + 46, pos + 46 + nameLen));
    pos += 46 + nameLen + extraLen + commentLen;

    if (name === entrySuffix || name.endsWith('/' + entrySuffix) || name.toLowerCase().endsWith(entrySuffix.toLowerCase())) {
      match = { name, method, compSize, uncompSize, localHeaderOff };
      break;
    }
  }
  if (!match) {
    throw new Error(`Entry matching '${entrySuffix}' not found inside ZIP archive`);
  }

  const lfh = match.localHeaderOff;
  if (lfh + 30 > u8.byteLength || dv.getUint32(lfh, true) !== 0x04034b50) {
    throw new Error('Malformed ZIP Local File Header');
  }
  const lNameLen = dv.getUint16(lfh + 26, true);
  const lExtraLen = dv.getUint16(lfh + 28, true);
  const dataStart = lfh + 30 + lNameLen + lExtraLen;
  const dataEnd = dataStart + match.compSize;
  if (dataEnd > u8.byteLength) {
    throw new Error('Truncated ZIP entry payload');
  }
  const compBytes = u8.subarray(dataStart, dataEnd);

  let rawBytes;
  if (match.method === 0) {
    rawBytes = compBytes;
  } else if (match.method === 8) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('Browser lacks native DecompressionStream(deflate-raw)');
    }
    const ds = new DecompressionStream('deflate-raw');
    const stream = new Blob([compBytes]).stream().pipeThrough(ds);
    rawBytes = new Uint8Array(await new Response(stream).arrayBuffer());
  } else {
    throw new Error(`Unsupported ZIP compression method ${match.method}`);
  }

  return {
    entryName: match.name,
    compressedBytes: match.compSize,
    uncompressedBytes: rawBytes.byteLength,
    text: dec.decode(rawBytes),
  };
}

/**
 * Exact Hensen 2015 Nature SI Sec. E/I/J/K/N integer heralding filter (runs 100% in client RAM).
 * Maps raw 17-column bell_open_data.txt candidate rows -> 245 valid trials -> 8 Fig. 4a counts & 16-cell table.
 */
export function runHensenHeraldingFilter(csvText, spec = DEFAULT_HERALDING_SPEC) {
  const s = { ...DEFAULT_HERALDING_SPEC, ...(spec || {}) };
  const sep = s.window_separation_ps;
  const lines = String(csvText || '').split(/\r?\n/);

  let totalRows = 0;
  let validTrials = 0;
  let rejectedOutOfWindow = 0;
  let rejectedSameChan = 0;
  let rejectedInvalidMarker = 0;
  let rejectedExcite = 0;
  let malformedLines = 0;

  // 4 settings: idx = a*2 + b
  const settings = [
    { a: 0, b: 0, label: '(0,0)', same: 0, diff: 0, wins: 0, losses: 0, total: 0 },
    { a: 0, b: 1, label: '(0,1)', same: 0, diff: 0, wins: 0, losses: 0, total: 0 },
    { a: 1, b: 0, label: '(1,0)', same: 0, diff: 0, wins: 0, losses: 0, total: 0 },
    { a: 1, b: 1, label: '(1,1)', same: 0, diff: 0, wins: 0, losses: 0, total: 0 },
  ];
  // 16-cell contingency table strictly in RAM: settingIdx -> { pp, pm, mp, mm }
  const cell16 = [
    { pp: 0, pm: 0, mp: 0, mm: 0 },
    { pp: 0, pm: 0, mp: 0, mm: 0 },
    { pp: 0, pm: 0, mp: 0, mm: 0 },
    { pp: 0, pm: 0, mp: 0, mm: 0 },
  ];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.startsWith('#')) continue;
    const cols = line.split(',');
    if (cols.length < 17) {
      malformedLines++;
      continue;
    }
    const t1 = Number.parseInt(cols[3], 10);
    const ch1 = Number.parseInt(cols[4], 10);
    const t2 = Number.parseInt(cols[5], 10);
    const ch2 = Number.parseInt(cols[6], 10);
    const a = Number.parseInt(cols[7], 10);
    const b = Number.parseInt(cols[8], 10);
    const roA = Number.parseInt(cols[11], 10);
    const roB = Number.parseInt(cols[12], 10);
    const excA = Number.parseInt(cols[13], 10);
    const excB = Number.parseInt(cols[14], 10);
    const invA = Number.parseInt(cols[15], 10);
    const invB = Number.parseInt(cols[16], 10);
    if (
      Number.isNaN(t1) || Number.isNaN(ch1) || Number.isNaN(t2) || Number.isNaN(ch2) ||
      Number.isNaN(a) || Number.isNaN(b) || Number.isNaN(roA) || Number.isNaN(roB) ||
      Number.isNaN(excA) || Number.isNaN(excB) || Number.isNaN(invA) || Number.isNaN(invB)
    ) {
      malformedLines++;
      continue;
    }

    totalRows++;

    const w1Ok =
      (ch1 === 0 && t1 >= s.ch0_w1_lo && t1 < s.ch0_w1_hi) ||
      (ch1 === 1 && t1 >= s.ch1_w1_lo && t1 < s.ch1_w1_hi);
    const w2Ok =
      (ch2 === 0 && t2 >= s.ch0_w1_lo + sep && t2 < s.ch0_w1_hi + sep) ||
      (ch2 === 1 && t2 >= s.ch1_w1_lo + sep && t2 < s.ch1_w1_hi + sep);
    const chanOk = ch1 !== ch2;
    const invOk =
      (invA === 0 || invA > s.invalid_marker_min_syncs) &&
      (invB === 0 || invB > s.invalid_marker_min_syncs);
    const excOk = excA === 0 && excB === 0;

    if (!w1Ok || !w2Ok) {
      rejectedOutOfWindow++;
      continue;
    }
    if (!chanOk) {
      rejectedSameChan++;
      continue;
    }
    if (!invOk) {
      rejectedInvalidMarker++;
      continue;
    }
    if (!excOk) {
      rejectedExcite++;
      continue;
    }
    if ((a !== 0 && a !== 1) || (b !== 0 && b !== 1)) {
      malformedLines++;
      continue;
    }

    validTrials++;
    const x = roA > s.readout_lo_ns && roA <= s.readout_hi_ns ? 1 : -1;
    const y = roB > s.readout_lo_ns && roB <= s.readout_hi_ns ? 1 : -1;
    const idx = a * 2 + b;
    const st = settings[idx];
    st.total++;
    const isSame = x === y;
    if (isSame) st.same++;
    else st.diff++;
    const isWin = a * b === 1 ? !isSame : isSame;
    if (isWin) st.wins++;
    else st.losses++;

    const c = cell16[idx];
    if (x === 1 && y === 1) c.pp++;
    else if (x === 1 && y === -1) c.pm++;
    else if (x === -1 && y === 1) c.mp++;
    else c.mm++;
  }

  let kWins = 0;
  let chshS = 0;
  for (let i = 0; i < 4; i++) {
    const st = settings[i];
    kWins += st.wins;
    const corr = st.total > 0 ? (st.same - st.diff) / st.total : 0;
    st.E = corr;
    chshS += i === 3 ? -corr : corr;
  }

  const matchesPublishedFig4a =
    validTrials === 245 &&
    kWins === 196 &&
    settings.every(
      (st, idx) =>
        st.same === PUBLISHED_FIG4A[idx].same &&
        st.diff === PUBLISHED_FIG4A[idx].diff
    );

  return {
    totalRows,
    validTrials,
    rejectedOutOfWindow,
    rejectedSameChan,
    rejectedInvalidMarker,
    rejectedExcite,
    malformedLines,
    settings,
    cell16,
    kWins,
    kLosses: validTrials - kWins,
    chshS,
    matchesPublishedFig4a,
  };
}

/**
 * Pure 3-state Causal Firewall transition controller (exported for deterministic tests).
 */
export function createCausalFirewall(initialStatus = CAUSAL_STATUS.RETROSPECTIVE) {
  let status = initialStatus;
  return {
    getStatus: () => status,
    isValidForE4: () => status === CAUSAL_STATUS.RETROSPECTIVE || status === CAUSAL_STATUS.PROSPECTIVE,
    isSandboxLocked: () => status === CAUSAL_STATUS.SANDBOX_INVALID,
    markSandboxTouched: () => {
      status = CAUSAL_STATUS.SANDBOX_INVALID;
      return status;
    },
    resetToCanonical: () => {
      status = CAUSAL_STATUS.RETROSPECTIVE;
      return status;
    },
  };
}

// Synthetic 5-row self-test fixture (zero 4TU data — fabricated timestamps testing valid + out-of-window + same-chan + invMarker + exc)
const SYNTHETIC_SELF_TEST_CSV = [
  '2026-01-01 00:00:00,1,1,5450000,0,5700000,1,0,0,100,100,12000,12100,0,0,0,0',
  '2026-01-01 00:00:01,1,1,5450000,1,5700000,0,1,1,100,100,12000,5000,0,0,300,0',
  '2026-01-01 00:00:02,1,1,5400000,0,5700000,1,0,1,100,100,12000,12000,0,0,0,0',
  '2026-01-01 00:00:03,1,1,5450000,0,5700000,0,1,0,100,100,12000,12000,0,0,0,0',
  '2026-01-01 00:00:04,1,1,5450000,0,5700000,1,0,1,100,100,12000,12000,0,0,100,0',
].join('\n');

function buildFig4aSvg(settings) {
  const W = 520;
  const H = 190;
  const padL = 44;
  const padR = 16;
  const padT = 22;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const maxVal = 70;

  const svg = svgEl('svg', {
    class: 'lab-fig4a-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': 'Hensen 2015 arXiv:1508.05949 Fig. 4a 8-bar counts across 4 CHSH settings',
  });

  // Gridlines
  for (const tick of [0, 20, 40, 60]) {
    const y = padT + plotH - (tick / maxVal) * plotH;
    svg.appendChild(svgEl('line', { x1: padL, y1: y.toFixed(1), x2: W - padR, y2: y.toFixed(1), class: 'lab-svg-grid' }));
    const lbl = svgEl('text', { x: padL - 6, y: (y + 3.5).toFixed(1), class: 'lab-svg-axis', 'text-anchor': 'end' });
    lbl.textContent = String(tick);
    svg.appendChild(lbl);
  }

  const grpW = plotW / 4;
  const barW = Math.min(34, grpW * 0.32);

  settings.forEach((st, i) => {
    const cx = padL + i * grpW + grpW * 0.5;
    const hSame = (st.same / maxVal) * plotH;
    const hDiff = (st.diff / maxVal) * plotH;
    const xSame = cx - barW - 3;
    const xDiff = cx + 3;
    const ySame = padT + plotH - hSame;
    const yDiff = padT + plotH - hDiff;

    const isAnti = i === 3;
    svg.appendChild(svgEl('rect', {
      x: xSame.toFixed(1),
      y: ySame.toFixed(1),
      width: barW.toFixed(1),
      height: Math.max(2, hSame).toFixed(1),
      rx: '2',
      class: isAnti ? 'lab-bar-loss' : 'lab-bar-win',
    }));
    svg.appendChild(svgEl('rect', {
      x: xDiff.toFixed(1),
      y: yDiff.toFixed(1),
      width: barW.toFixed(1),
      height: Math.max(2, hDiff).toFixed(1),
      rx: '2',
      class: isAnti ? 'lab-bar-win' : 'lab-bar-loss',
    }));

    const tSame = svgEl('text', { x: (xSame + barW / 2).toFixed(1), y: (ySame - 4).toFixed(1), class: 'lab-svg-val', 'text-anchor': 'middle' });
    tSame.textContent = String(st.same);
    svg.appendChild(tSame);

    const tDiff = svgEl('text', { x: (xDiff + barW / 2).toFixed(1), y: (yDiff - 4).toFixed(1), class: 'lab-svg-val', 'text-anchor': 'middle' });
    tDiff.textContent = String(st.diff);
    svg.appendChild(tDiff);

    const tGrp = svgEl('text', { x: cx.toFixed(1), y: (H - 16).toFixed(1), class: 'lab-svg-lbl', 'text-anchor': 'middle' });
    tGrp.textContent = `${st.label} · n=${st.total}`;
    svg.appendChild(tGrp);

    const tE = svgEl('text', { x: cx.toFixed(1), y: (H - 4).toFixed(1), class: 'lab-svg-sub', 'text-anchor': 'middle' });
    const eVal = ((st.same - st.diff) / st.total).toFixed(3);
    tE.textContent = `E=${Number(eVal) >= 0 ? '+' : ''}${eVal}`;
    svg.appendChild(tE);
  });

  return svg;
}

export async function mountLabCockpit(rootEl, hooks = {}) {
  const { onVerifyProof, onOpenInIndex, onOpenInGraph } = hooks;
  rootEl.textContent = '';

  const loadingBanner = domEl('div', 'lab-loading', 'LOADING /lab.json · ZERO DO RPCS · ZERO 4TU BUNDLED…');
  rootEl.appendChild(loadingBanner);

  let manifest = null;
  try {
    let res = await fetch('/lab.json');
    if (!res.ok) res = await fetch('/data/lab.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    manifest = await res.json();
  } catch (err) {
    loadingBanner.textContent = `Failed to load /lab.json: ${err.message || err}`;
    return { destroy() {} };
  }

  rootEl.textContent = '';

  const firewall = createCausalFirewall(manifest.causal_status || CAUSAL_STATUS.RETROSPECTIVE);
  const canonWin = manifest.inference?.anytime_ville?.win_num ?? 1092;
  const canonLoss = manifest.inference?.anytime_ville?.loss_num ?? 819;
  const canonDen = manifest.inference?.anytime_ville?.bet_den ?? 1024;
  const xiNum = manifest.inference?.fixed_horizon?.xi_ub_num ?? 300013;
  const xiDen = manifest.inference?.fixed_horizon?.xi_ub_den ?? 400000;
  const kWins = manifest.published_fig4a?.k_wins ?? 196;
  const kLosses = manifest.published_fig4a?.k_losses ?? 49;
  const fig4aSettings = manifest.published_fig4a?.settings || PUBLISHED_FIG4A;

  // Dedicated lazy Web Worker for nanoda_lib verification inside Panel 1
  let kWorker = null;
  let kReqId = 0;

  // === Top Toolbar ===
  const toolbar = domEl('div', 'lab-toolbar');
  const tbLeft = domEl('div', 'lab-tb-left');
  tbLeft.appendChild(domEl('span', 'badge badge-live lab-e4-badge', 'E4 RAW-DATA LAB'));
  tbLeft.appendChild(domEl('span', 'lab-tb-title', manifest.title || 'Hensen 2015 Loophole-Free Bell Test'));
  const causalPill = domEl('span', 'pill lab-causal-pill lab-causal-retro', 'CAUSAL: RetrospectiveCanonical');
  tbLeft.appendChild(causalPill);

  const tbRight = domEl('div', 'lab-tb-right');
  const btnIndex = domEl('button', 'btn btn-xs', 'LEAN MODULES');
  btnIndex.type = 'button';
  btnIndex.title = 'Open PhysProof.Validation.RawData modules in Index';
  btnIndex.addEventListener('click', () => onOpenInIndex?.('PhysProof.Validation.RawData'));

  const btnGraph = domEl('button', 'btn btn-xs', 'E4 IN #GRAPH');
  btnGraph.type = 'button';
  btnGraph.title = 'Jump to #graph EMPIRICAL lens showing E4 nodes';
  btnGraph.addEventListener('click', () => onOpenInGraph?.());

  const jsonLink = domEl('a', 'btn btn-xs', 'LAB.JSON ↗');
  jsonLink.href = '/lab.json';
  jsonLink.target = '_blank';
  jsonLink.rel = 'noopener';

  tbRight.append(btnIndex, btnGraph, jsonLink);
  toolbar.append(tbLeft, tbRight);

  // === 2x2 Cockpit Grid ===
  const grid = domEl('div', 'lab-grid');

  // ---------------------------------------------------------------------------
  // PANEL 1: Dual Inference & 1-Click nanoda_lib Wasm Verify Card
  // ---------------------------------------------------------------------------
  const p1 = domEl('section', 'lab-card lab-p1');
  p1.setAttribute('aria-label', 'Dual Inference and nanoda_lib Wasm Verification');
  const p1Hdr = domEl('div', 'lab-card-hdr');
  p1Hdr.append(
    domEl('span', 'lab-card-title', 'PANEL 1 · DUAL INFERENCE & IN-BROWSER nanoda_lib KERNEL CHECK'),
    domEl('span', 'pill c-pure', 'PP-0035 · propext ONLY')
  );

  const dualRow = domEl('div', 'lab-dual-row');

  // Card 1A: Fixed-Horizon Biased Elkouss-Wehner (Headline Primary)
  const ewBox = domEl('div', 'lab-stat-box lab-stat-primary');
  ewBox.append(
    domEl('div', 'lab-stat-k', 'HEADLINE FIXED-HORIZON · BIASED ELKOUSS–WEHNER'),
    domEl('div', 'lab-stat-v c-live', 'p ≤ 0.039175'),
    domEl('div', 'lab-stat-s', 'Exact 4,560-bit binomial tail · n=245, k=196 · τ=1.08×10⁻⁵ · ξ_ub=300013/400000 (< 0.04; Nature reports 0.039)')
  );

  // Card 1B: Honest Anytime-Valid Setting-Conditional Ville (SAVI)
  const villeBox = domEl('div', 'lab-stat-box');
  villeBox.append(
    domEl('div', 'lab-stat-k', 'ANYTIME-VALID SAVI · SETTING-CONDITIONAL DYADIC VILLE'),
    domEl('div', 'lab-stat-v c-pure', 'W₂₄₅ ≥ 5.2367 · p ≤ 0.1910'),
    domEl('div', 'lab-stat-s', 'Admissible symmetric bet (1092/1024, 819/1024) · IsSettingMarginalBalanced blocks marginal-skew W=1017.91 p-hack')
  );
  dualRow.append(ewBox, villeBox);

  // 1-Click nanoda_lib Wasm Verify Action Bar
  const verifyBar = domEl('div', 'lab-verify-bar');
  const btnVerify = domEl('button', 'btn btn-verify lab-verify-btn', '⚡ VERIFY IN BROWSER (nanoda_lib Wasm)');
  btnVerify.type = 'button';
  btnVerify.id = 'lab-verify-btn';

  const btnDrawer = domEl('button', 'btn btn-xs', 'OPEN IN VERIFY DRAWER');
  btnDrawer.type = 'button';
  btnDrawer.addEventListener('click', () => onVerifyProof?.(manifest.proof?.key || 'hensen2015_e4'));

  const verifyStatus = domEl('span', 'pill pill-muted', 'READY · 410.3 KB gz · 928 decls');
  verifyStatus.id = 'lab-verify-status';
  verifyBar.append(btnVerify, btnDrawer, verifyStatus);

  const verifyOut = domEl('div', 'lab-verify-out');
  verifyOut.id = 'lab-verify-out';
  verifyOut.appendChild(
    domEl(
      'div',
      'lab-verify-hint',
      'Click to download /proof-hensen2015_e4.ndjson.gz (410.3 KB) and typecheck MicroKernel.hensen2015_e4_certificate inside public/kernel.wasm (nanoda_lib 0.4.33).'
    )
  );

  btnVerify.addEventListener('click', () => {
    btnVerify.disabled = true;
    verifyStatus.className = 'pill c-sorry';
    verifyStatus.textContent = 'FETCHING kernel.wasm + closure…';
    verifyOut.textContent = '';

    if (!kWorker) {
      kWorker = new Worker(assetUrl('/kernel_worker.js'), { type: 'module' });
      kWorker.addEventListener('error', (errEv) => {
        btnVerify.disabled = false;
        verifyStatus.className = 'pill c-ax';
        verifyStatus.textContent = `WORKER ERR: ${errEv.message || 'load failed'}`;
        verifyOut.textContent = '';
        verifyOut.appendChild(domEl('div', 'lab-err-msg', errEv.message || 'Failed to execute kernel_worker.js'));
      });
    }
    const reqId = ++kReqId;
    const onMsg = (ev) => {
      const m = ev.data || {};
      if (m.id !== reqId) return;
      if (m.type === 'stage') {
        if (m.stage === 'decompressing') {
          verifyStatus.textContent = `DECOMPRESSING ${(m.gzBytes / 1024).toFixed(1)} KB…`;
        } else if (m.stage === 'typechecking') {
          verifyStatus.textContent = `TYPECHECKING ${(m.rawBytes / (1024 * 1024)).toFixed(2)} MB…`;
        }
      } else if (m.type === 'progress') {
        verifyStatus.textContent = `KERNEL ${m.checked}/${m.total} decls…`;
      } else if (m.type === 'done') {
        kWorker.removeEventListener('message', onMsg);
        btnVerify.disabled = false;
        const r = m.report || {};
        const t = m.timings || {};
        const ok = Boolean(r.ok && r.standard_axioms_only);
        verifyStatus.className = ok ? 'pill c-pure' : 'pill c-ax';
        verifyStatus.textContent = ok
          ? `VERIFIED ✓ · ${t.verifyMs} ms · ${r.decls_checked} decls`
          : `FAILED · ${r.error || 'kernel rejection'}`;
        verifyOut.textContent = '';
        const kv = domEl('div', 'lab-kv-grid');
        const rows = [
          ['STATUS', ok ? 'PASS (nanoda_lib 0.4.33)' : 'FAIL', ok ? 'c-pure' : 'c-ax'],
          ['VERIFY TIME', `${t.verifyMs} ms (total ${t.totalMs} ms)`, 'c-live'],
          ['DECLS CHECKED', String(r.decls_checked ?? '—'), ''],
          ['AXIOMS', Array.isArray(r.axioms) ? `[${r.axioms.join(', ')}]` : '—', 'c-pure'],
          ['STANDARD ONLY', String(Boolean(r.standard_axioms_only)), ok ? 'c-pure' : 'c-ax'],
          ['CLOSURE SIZE', `${(t.gzBytes / 1024).toFixed(1)} KB gz / ${(t.rawBytes / (1024 * 1024)).toFixed(2)} MB raw`, ''],
        ];
        for (const [k, v, cls] of rows) {
          const cell = domEl('div', 'lab-kv-cell');
          cell.append(domEl('span', 'lab-kv-k', k), domEl('span', `lab-kv-v ${cls}`.trim(), v));
          kv.appendChild(cell);
        }
        verifyOut.appendChild(kv);
      } else if (m.type === 'error') {
        kWorker.removeEventListener('message', onMsg);
        btnVerify.disabled = false;
        verifyStatus.className = 'pill c-ax';
        verifyStatus.textContent = `ERROR: ${m.error}`;
        verifyOut.textContent = '';
        verifyOut.appendChild(domEl('div', 'lab-err-msg', m.error));
      }
    };
    kWorker.addEventListener('message', onMsg);
    kWorker.postMessage({
      id: reqId,
      url: manifest.proof?.url || '/proof-hensen2015_e4.ndjson.gz',
      targetDecl: manifest.proof?.decl || 'PhysProof.Validation.RawData.MicroKernel.hensen2015_e4_certificate',
    });
  });

  // 4 Negative Controls Strip
  const ncHdr = domEl('div', 'lab-sub-hdr', '4 KERNEL-PROVED NEGATIVE CONTROLS (PP-0151 · INSIDE CLOSURE)');
  const ncList = domEl('div', 'lab-nc-grid');
  for (const nc of manifest.negative_controls || []) {
    const item = domEl('div', 'lab-nc-item');
    item.title = nc.decl || '';
    item.append(
      domEl('div', 'lab-nc-lbl', `✓ ${nc.label}`),
      domEl('div', 'lab-nc-sub', nc.summary)
    );
    ncList.appendChild(item);
  }

  p1.append(p1Hdr, dualRow, verifyBar, verifyOut, ncHdr, ncList);

  // ---------------------------------------------------------------------------
  // PANEL 2: 8-Bar Fig. 4a / CHSH Matrix & Watermarked Post-Hoc Sandbox (Kill K2)
  // ---------------------------------------------------------------------------
  const p2 = domEl('section', 'lab-card lab-p2 lab-e4-valid');
  p2.id = 'lab-sandbox-panel';
  p2.setAttribute('aria-label', 'Published Fig. 4a Counts and Post-Hoc Sandbox');

  const p2Hdr = domEl('div', 'lab-card-hdr');
  const p2Badge = domEl('span', 'pill c-live', 'S = 2.4225 > 2.0 LHV (2√2 = 2.8284)');
  p2Hdr.append(
    domEl('span', 'lab-card-title', 'PANEL 2 · arXiv:1508.05949 FIG. 4a COUNTS & POST-HOC SANDBOX'),
    p2Badge
  );

  // Un-dismissible Watermark Banner (hidden only while status === RetrospectiveCanonical)
  const watermark = domEl('div', 'lab-sandbox-watermark');
  watermark.id = 'lab-sandbox-watermark';
  watermark.hidden = true;
  watermark.setAttribute('role', 'alert');
  watermark.append(
    domEl('span', 'lab-wm-stamp', 'POST-HOC SANDBOX — INVALID FOR E4 INFERENCE'),
    domEl('span', 'lab-wm-note', 'Parameters modified after observing data. All green/cyan E4 inference chrome is stripped until reset to canonical replay.')
  );

  // 8-Bar SVG Chart
  const chartWrap = domEl('div', 'lab-chart-wrap');
  chartWrap.appendChild(buildFig4aSvg(fig4aSettings));

  // Interactive Sandbox Controls (Kill Switch K2)
  const sbBox = domEl('div', 'lab-sb-controls');
  sbBox.appendChild(
    domEl('div', 'lab-sub-hdr', 'INTERACTIVE SETTING-CONDITIONAL BET EXPLORER (TOUCHING ANY SLIDER LOCKS SANDBOX WATERMARK)')
  );

  const slRow = domEl('div', 'lab-slider-row');

  const winWrap = domEl('label', 'lab-slider-lbl');
  const winValTxt = domEl('span', 'pill', `w_win = ${canonWin}/1024 (${(canonWin / canonDen).toFixed(4)})`);
  const winSlider = document.createElement('input');
  winSlider.type = 'range';
  winSlider.id = 'lab-win-slider';
  winSlider.min = '1024';
  winSlider.max = '1360';
  winSlider.step = '1';
  winSlider.value = String(canonWin);
  winSlider.setAttribute('aria-label', 'Win bet multiplier numerator over 1024');
  winWrap.append(winValTxt, winSlider);

  const lossWrap = domEl('label', 'lab-slider-lbl');
  const lossValTxt = domEl('span', 'pill', `w_loss = ${canonLoss}/1024 (${(canonLoss / canonDen).toFixed(4)})`);
  const lossSlider = document.createElement('input');
  lossSlider.type = 'range';
  lossSlider.id = 'lab-loss-slider';
  lossSlider.min = '256';
  lossSlider.max = '1024';
  lossSlider.step = '1';
  lossSlider.value = String(canonLoss);
  lossSlider.setAttribute('aria-label', 'Loss bet multiplier numerator over 1024');
  lossWrap.append(lossValTxt, lossSlider);

  slRow.append(winWrap, lossWrap);

  const sbReadout = domEl('div', 'lab-sb-readout');
  sbReadout.id = 'lab-sb-readout';

  const sbBtns = domEl('div', 'lab-sb-btns');
  const btnAttack = domEl('button', 'btn btn-xs lab-btn-warn', 'TEST BLOCKED MARGINAL-SKEW ATTACK');
  btnAttack.type = 'button';
  btnAttack.id = 'lab-marginal-attack-btn';

  const btnReset = domEl('button', 'btn btn-xs', 'RESET TO CANONICAL RETROSPECTIVE REPLAY');
  btnReset.type = 'button';
  btnReset.id = 'lab-sandbox-reset-btn';
  sbBtns.append(btnAttack, btnReset);

  const attackNote = domEl('div', 'lab-attack-note');
  attackNote.id = 'lab-attack-note';
  attackNote.hidden = true;

  function syncSandboxState(fromUserInteraction = false) {
    if (fromUserInteraction) {
      firewall.markSandboxTouched();
    }
    const wN = Number.parseInt(winSlider.value, 10);
    const lN = Number.parseInt(lossSlider.value, 10);
    winValTxt.textContent = `w_win = ${wN}/1024 (${(wN / canonDen).toFixed(4)})`;
    lossValTxt.textContent = `w_loss = ${lN}/1024 (${(lN / canonDen).toFixed(4)})`;

    const adm = checkSettingConditionalAdmissible(wN, lN, canonDen, xiNum, xiDen);
    const ville = computeSymmetricVille(kWins, kLosses, wN, lN, canonDen);
    const locked = firewall.isSandboxLocked();

    // Update Causal Status Pill & Strip E4 Chrome on Sandbox Lock
    if (locked) {
      causalPill.className = 'pill lab-causal-pill lab-causal-invalid';
      causalPill.textContent = 'CAUSAL: PostHocSandboxInvalid';
      p2.classList.remove('lab-e4-valid');
      p2.classList.add('lab-sandbox-invalid');
      p2Badge.className = 'pill c-ax';
      p2Badge.textContent = 'SANDBOX LOCKED · NOT VALID FOR E4';
      watermark.hidden = false;
    } else {
      causalPill.className = 'pill lab-causal-pill lab-causal-retro';
      causalPill.textContent = `CAUSAL: ${firewall.getStatus()}`;
      p2.classList.add('lab-e4-valid');
      p2.classList.remove('lab-sandbox-invalid');
      p2Badge.className = 'pill c-live';
      p2Badge.textContent = 'S = 2.4225 > 2.0 LHV (2√2 = 2.8284)';
      watermark.hidden = true;
    }

    sbReadout.textContent = '';
    if (!adm.admissible) {
      sbReadout.appendChild(
        domEl(
          'div',
          'lab-sb-reject',
          `INADMISSIBLE BET — VIOLATES LHV SUPERMARTINGALE (max E_LHV[W] = ${adm.maxExpectedWealth.toFixed(6)} > 1.0 under τ=1.08e-5). Wealth suppressed.`
        )
      );
    } else {
      const prefix = locked ? '[SANDBOX ONLY · INVALID FOR E4] ' : '[CANONICAL RETROSPECTIVE] ';
      sbReadout.appendChild(
        domEl(
          'div',
          locked ? 'lab-sb-warn' : 'lab-sb-ok',
          `${prefix}Admissible (max E_LHV[W] = ${adm.maxExpectedWealth.toFixed(6)} ≤ 1) · W₂₄₅ = ${ville.wealth.toFixed(4)} · p_Ville = ${ville.pVille.toFixed(4)}`
        )
      );
    }
  }

  winSlider.addEventListener('input', () => {
    attackNote.hidden = true;
    syncSandboxState(true);
  });
  lossSlider.addEventListener('input', () => {
    attackNote.hidden = true;
    syncSandboxState(true);
  });
  btnAttack.addEventListener('click', () => {
    firewall.markSandboxTouched();
    syncSandboxState(true);
    attackNote.hidden = false;
    attackNote.textContent = '';
    attackNote.append(
      domEl('div', 'lab-sb-reject', 'REJECTED BY KERNEL · IsSettingMarginalBalanced FAILED'),
      domEl(
        'div',
        'lab-nc-sub',
        'A naive unconditional bet weighting settings by observed (53,79,62,51) counts — e.g., (86,129,101,84)/100 — games setting-marginal imbalance rather than violating local realism. MicroKernel.negControl_inadmissible_bet_rejected mathematically blocks it so spurious wealth cannot be claimed.'
      )
    );
  });
  btnReset.addEventListener('click', () => {
    winSlider.value = String(canonWin);
    lossSlider.value = String(canonLoss);
    attackNote.hidden = true;
    firewall.resetToCanonical();
    syncSandboxState(false);
  });

  syncSandboxState(false);
  sbBox.append(slRow, sbReadout, sbBtns, attackNote);
  p2.append(p2Hdr, watermark, chartWrap, sbBox);

  // ---------------------------------------------------------------------------
  // PANEL 3: 100% In-RAM Client-Side data.zip / bell_open_data.txt Verifier
  // ---------------------------------------------------------------------------
  const p3 = domEl('section', 'lab-card lab-p3');
  p3.setAttribute('aria-label', 'Client-Side Raw Data Drop Verifier');
  const p3Hdr = domEl('div', 'lab-card-hdr');
  p3Hdr.append(
    domEl('span', 'lab-card-title', 'PANEL 3 · 100% IN-RAM CLIENT-SIDE RAW-DATA VERIFIER'),
    domEl('span', 'pill c-pure', '0 BYTES UPLOADED · ZERO 4TU ON R2')
  );

  const p3Guide = domEl('div', 'lab-drop-guide');
  const guideTxt = domEl(
    'span',
    'lab-guide-txt',
    'Download Hensen et al. (2015) data.zip independently from 4TU.ResearchData (149 KB), then drop data.zip or bell_open_data.txt here to verify SHA-256 and reproduce all 8 Fig. 4a counts strictly in browser RAM: '
  );
  const archiveLink = domEl('a', 'mono-link', '4TU DOI 10.4121/uuid:6e19e9b2… ↗');
  archiveLink.href = manifest.provenance?.raw_archive_url || 'https://doi.org/10.4121/uuid:6e19e9b2-4a2d-40b5-8dd3-a660bf3c0a31';
  archiveLink.target = '_blank';
  archiveLink.rel = 'noopener';
  p3Guide.append(guideTxt, archiveLink);

  const dropZone = domEl('div', 'lab-drop-zone');
  dropZone.id = 'lab-drop-zone';
  dropZone.tabIndex = 0;
  dropZone.setAttribute('role', 'button');
  dropZone.setAttribute('aria-label', 'Drop data.zip or bell_open_data.txt for in-RAM SHA-256 and heralding filter verification');

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.id = 'lab-file-input';
  fileInput.accept = '.zip,.txt,.csv';
  fileInput.className = 'sr-only';

  dropZone.append(
    domEl('div', 'lab-drop-title', 'DROP data.zip OR bell_open_data.txt HERE (OR CLICK TO SELECT)'),
    domEl('div', 'lab-drop-sub', `Expected data.zip SHA-256: ${(manifest.provenance?.expected_zip_sha256 || '').slice(0, 24)}… · Native DecompressionStream('deflate-raw')`)
  );

  const dropBtns = domEl('div', 'lab-drop-btns');
  const btnSelfTest = domEl('button', 'btn btn-xs', 'RUN SYNTHETIC 5-ROW FILTER SELF-TEST');
  btnSelfTest.type = 'button';
  btnSelfTest.id = 'lab-selftest-btn';
  const btnClearDrop = domEl('button', 'btn btn-xs', 'CLEAR RAM');
  btnClearDrop.type = 'button';
  dropBtns.append(btnSelfTest, btnClearDrop);

  const dropOut = domEl('div', 'lab-drop-out');
  dropOut.id = 'lab-drop-out';
  dropOut.appendChild(
    domEl('div', 'lab-verify-hint', 'Waiting for local file drop (zero network transfer; local 16-cell contingency table stays strictly in volatile client RAM).')
  );

  function renderFilterReport(res, metaInfo) {
    dropOut.textContent = '';
    const sum = domEl('div', 'lab-kv-grid');
    const expectedSha = (manifest.provenance?.expected_zip_sha256 || '').toLowerCase();
    const shaMatch = metaInfo.sha256 && expectedSha && metaInfo.sha256.toLowerCase() === expectedSha;
    const rows = [
      ['INPUT', metaInfo.label, ''],
      ['SHA-256', metaInfo.sha256 ? `${metaInfo.sha256.slice(0, 16)}… ${metaInfo.isZip ? (shaMatch ? '(EXACT MATCH ✓)' : '(DIFFERS)') : '(RAW TXT)'}` : 'SYNTHETIC', shaMatch ? 'c-pure' : 'c-live'],
      ['CANDIDATE → VALID', `${res.totalRows.toLocaleString('en-US')} rows → ${res.validTrials} trials`, res.matchesPublishedFig4a ? 'c-pure' : 'c-live'],
      ['FIG. 4a BIT-EXACT', res.matchesPublishedFig4a ? '8/8 COUNTS MATCH ✓ (k=196, S=2.4225)' : `k=${res.kWins}/${res.validTrials} (S=${res.chshS.toFixed(4)})`, res.matchesPublishedFig4a ? 'c-pure' : 'c-sorry'],
      ['REJECTED BREAKDOWN', `window=${res.rejectedOutOfWindow} · sameCh=${res.rejectedSameChan} · invMark=${res.rejectedInvalidMarker} · exc=${res.rejectedExcite}`, ''],
      ['IN-RAM ELAPSED', `${metaInfo.elapsedMs.toFixed(1)} ms · 0 bytes uploaded`, 'c-pure'],
    ];
    for (const [k, v, cls] of rows) {
      const cell = domEl('div', 'lab-kv-cell');
      cell.append(domEl('span', 'lab-kv-k', k), domEl('span', `lab-kv-v ${cls}`.trim(), v));
      sum.appendChild(cell);
    }
    dropOut.appendChild(sum);

    // Locally computed 16-cell contingency table strictly in client RAM
    if (res.validTrials > 0) {
      dropOut.appendChild(domEl('div', 'lab-sub-hdr', 'CLIENT-RAM 16-CELL CONTINGENCY TABLE (VOLATILE · NEVER TRANSMITTED)'));
      const tbl = domEl('table', 'tel-tbl lab-cell16-tbl');
      const thead = document.createElement('thead');
      const htr = document.createElement('tr');
      for (const h of ['(a,b)', '(+,+)', '(+,-)', '(-,+)', '(-,-)', 'SAME', 'DIFF', 'E(a,b)']) {
        htr.appendChild(domEl('th', h === '(a,b)' ? '' : 'num', h));
      }
      thead.appendChild(htr);
      const tbody = document.createElement('tbody');
      res.settings.forEach((st, idx) => {
        const c = res.cell16[idx];
        const tr = document.createElement('tr');
        tr.append(
          domEl('td', '', st.label),
          domEl('td', 'num', String(c.pp)),
          domEl('td', 'num', String(c.pm)),
          domEl('td', 'num', String(c.mp)),
          domEl('td', 'num', String(c.mm)),
          domEl('td', 'num', String(st.same)),
          domEl('td', 'num', String(st.diff)),
          domEl('td', 'num', st.total > 0 ? st.E.toFixed(4) : '—')
        );
        tbody.appendChild(tr);
      });
      tbl.append(thead, tbody);
      const tblWrap = domEl('div', 'tel-tbl-wrap lab-tbl-wrap');
      tblWrap.appendChild(tbl);
      dropOut.appendChild(tblWrap);
    }
  }

  async function handleLocalFile(file) {
    if (!file) return;
    dropOut.textContent = '';
    dropOut.appendChild(domEl('div', 'lab-verify-hint', `Inspecting ${file.name} (${file.size.toLocaleString('en-US')} B) strictly in browser RAM…`));
    const t0 = performance.now();
    try {
      const buf = await file.arrayBuffer();
      const sha = await sha256Hex(buf);
      const u8 = new Uint8Array(buf);
      const isZip = u8.byteLength >= 4 && u8[0] === 0x50 && u8[1] === 0x4b;
      let text;
      let label = file.name;
      if (isZip) {
        const extracted = await parseZipAndExtractEntry(buf, manifest.provenance?.expected_entry_name || 'bell_open_data.txt');
        text = extracted.text;
        label = `${file.name} -> ${extracted.entryName}`;
      } else {
        text = new TextDecoder('utf-8').decode(u8);
      }
      const res = runHensenHeraldingFilter(text, manifest.heralding_spec || DEFAULT_HERALDING_SPEC);
      renderFilterReport(res, { label, sha256: sha, isZip, elapsedMs: performance.now() - t0 });
    } catch (err) {
      dropOut.textContent = '';
      dropOut.appendChild(domEl('div', 'lab-err-msg', `Client-side verification error: ${err.message || err}`));
    }
  }

  dropZone.addEventListener('click', () => fileInput.click());
  dropZone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInput.click();
    }
  });
  fileInput.addEventListener('change', () => {
    const f = fileInput.files && fileInput.files[0];
    if (f) handleLocalFile(f);
    fileInput.value = '';
  });
  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('lab-drop-active');
  });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('lab-drop-active'));
  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('lab-drop-active');
    const f = e.dataTransfer?.files?.[0];
    if (f) handleLocalFile(f);
  });

  btnSelfTest.addEventListener('click', () => {
    const t0 = performance.now();
    const res = runHensenHeraldingFilter(SYNTHETIC_SELF_TEST_CSV, manifest.heralding_spec || DEFAULT_HERALDING_SPEC);
    renderFilterReport(res, {
      label: 'Synthetic 5-Row Fixture (2 valid, 3 negative controls rejected)',
      sha256: '',
      isZip: false,
      elapsedMs: performance.now() - t0,
    });
  });

  btnClearDrop.addEventListener('click', () => {
    dropOut.textContent = '';
    dropOut.appendChild(domEl('div', 'lab-verify-hint', 'Client RAM cleared. Zero bytes persisted or transmitted.'));
  });

  p3.append(p3Hdr, p3Guide, dropZone, fileInput, dropBtns, dropOut);

  // ---------------------------------------------------------------------------
  // PANEL 4: Honest TCB & 5-Stage Provenance Drawer
  // ---------------------------------------------------------------------------
  const p4 = domEl('section', 'lab-card lab-p4');
  p4.setAttribute('aria-label', 'Honest Trusted Computing Base and Provenance');
  const p4Hdr = domEl('div', 'lab-card-hdr');
  p4Hdr.append(
    domEl('span', 'lab-card-title', 'PANEL 4 · HONEST TCB & 5-STAGE PROVENANCE BOUNDARY'),
    domEl('span', 'pill c-sorry', 'heraldingFilterKernelChecked = false')
  );

  const tcb = manifest.physical_assumptions || {};
  const tcbGrid = domEl('div', 'lab-kv-grid');
  const tcbRows = [
    ['heraldingFilterKernelChecked', String(Boolean(tcb.heralding_filter_kernel_checked)), 'c-sorry'],
    ['spacelikeSeparated', `${String(Boolean(tcb.spacelike_separated))} (${tcb.separation_meters || 1280} m Delft link)`, 'c-pure'],
    ['rngBiasBound (τ)', String(tcb.rng_bias_bound || '1.08e-5'), 'c-live'],
    ['fairSamplingScope', String(tcb.fair_sampling_scope || 'event-ready heralding'), ''],
    ['parserSpecHash', String(tcb.parser_spec_hash || 'hensen2015-si-ek-integer-window-v1'), ''],
    ['zeroBundledRawData', `${String(Boolean(manifest.provenance?.zero_bundled_raw_data))} (CC0-1.0 vs 4TU Art. 4/9)`, 'c-pure'],
  ];
  for (const [k, v, cls] of tcbRows) {
    const cell = domEl('div', 'lab-kv-cell');
    cell.append(domEl('span', 'lab-kv-k', k), domEl('span', `lab-kv-v ${cls}`.trim(), v));
    tcbGrid.appendChild(cell);
  }

  const stageHdr = domEl('div', 'lab-sub-hdr', '5-STAGE END-TO-END PROVENANCE & TRUST CHAIN');
  const stages = [
    ['1. External Archive (TCB)', '4TU.ResearchData data.zip (SHA-256 c28eb0f0…), DOI 10.1038/nature15759 — never hosted on R2 or Git.'],
    ['2. Client-RAM Filter (TCB)', 'Browser-side integer heralding filter (heraldingFilterKernelChecked = false): 4,746 rows -> 245 heralded trials.'],
    ['3. Published Aggregates', '8 aggregate counts from arXiv:1508.05949 Fig. 4a: (46,7), (63,16), (46,16), (10,41) · n=245, k=196, S=2.4225.'],
    ['4. Init-Only MicroKernel', '928 declarations, propext only, 0 Mathlib, 0 native_decide: exact 4,560-bit tail p ≤ 0.039175 + setting-conditional Ville p ≤ 0.1910.'],
    ['5. Wasm + Mathlib Bridge', 'In-browser nanoda_lib 0.4.33 typecheck (<150 ms) + CI Mathlib BellBridge -> chsh_pointwise (PP-0035, grade := whole).'],
  ];
  const stageList = domEl('ol', 'lab-stage-list');
  for (const [sTitle, sDesc] of stages) {
    const li = domEl('li', 'lab-stage-item');
    li.append(domEl('span', 'lab-stage-k', sTitle), domEl('span', 'lab-stage-v', sDesc));
    stageList.appendChild(li);
  }

  const firewallNote = domEl(
    'div',
    'lab-firewall-box',
    '3-State Causal Firewall: RetrospectiveCanonical (fixed protocol replay on Hensen 2015) · PostHocSandboxInvalid (any interactive parameter edit locks un-dismissible watermark) · ProspectivePreCommitted (reserved for pre-registered hash-committed future runs).'
  );

  p4.append(p4Hdr, tcbGrid, stageHdr, stageList, firewallNote);

  grid.append(p1, p2, p3, p4);
  rootEl.append(toolbar, grid);

  return {
    destroy() {
      if (kWorker) {
        kWorker.terminate();
        kWorker = null;
      }
    },
  };
}
