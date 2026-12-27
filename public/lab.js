// PhysProof Live — Lazy-Loaded Track 3 v1 Raw-Data Experimental Verification Cockpit (#lab)
// Zero cold-boot bytes on / · Zero DO RPCs · Zero /lab.wasm (reuses ui.wasm + kernel.wasm) · Zero 4TU bytes on R2/Git · Strict CSP.
const { loadUiWasm } = await import(`./ui_wasm.js${new URL(import.meta.url).search}`);
const { LANDAUER_DEFAULTS, computeLandauerHeat } = await import(`./landauer_calc.js${new URL(import.meta.url).search}`);
const { MISSING, fig, fixed, has, plain, ratioOf } = await import(`./figures.js${new URL(import.meta.url).search}`);

export { computeLandauerHeat };

const uiWasm = await loadUiWasm();
const textEnc = new TextEncoder();
const textDec = new TextDecoder('utf-8');
const SVG_NS = 'http://www.w3.org/2000/svg';
const ASSET_V = (() => {
  try {
    return new URL(import.meta.url).searchParams.get('v') || '';
  } catch {
    return '';
  }
})();
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);

function ensureLabCss() {
  if (typeof document === 'undefined' || document.getElementById('lab-css-link')) return;
  const link = document.createElement('link');
  link.id = 'lab-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/lab.css');
  document.head.appendChild(link);
}

export const CAUSAL_STATUS = Object.freeze({
  RETROSPECTIVE: 'RetrospectiveCanonical',
  SANDBOX_INVALID: 'PostHocSandboxInvalid',
  PROSPECTIVE: 'ProspectivePreCommitted',
});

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

const yesNo = (value) => (typeof value === 'boolean' ? String(value) : MISSING);
const subscript = (value) => fig(value, (n) => [...String(n)].map((d) => '₀₁₂₃₄₅₆₇₈₉'[d]).join(''));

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
 * Exact setting-conditional admissibility check executed natively in bare-metal #![no_std] Rust (`ui.wasm`).
 * Matches MicroKernel.lean: xi_ub * (winNum/den) + (1 - xi_ub) * (lossNum/den) <= 1.
 */
export function checkSettingConditionalAdmissible(
  winNum,
  lossNum,
  den = 1024,
  xiNum = 300013,
  xiDen = 400000
) {
  const wN = Math.max(0, Math.round(winNum));
  const lN = Math.max(0, Math.round(lossNum));
  const d = Math.max(1, Math.round(den));
  const xN = Math.max(0, Math.round(xiNum));
  const xD = Math.max(1, Math.round(xiDen));
  const admissible = uiWasm.lab_check_admissible(wN, lN, d, xN, xD) === 1;
  const maxExpectedWealth = (xN * wN + (xD - xN) * lN) / (xD * d);
  return { admissible, maxExpectedWealth, margin: 1 - maxExpectedWealth };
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

export const MIN_MERKLE_CHUNK_BYTES = 4 * 1024 * 1024;
export const MERKLE_CHUNK_BYTES = 8 * 1024 * 1024;
export const MAX_MERKLE_CHUNK_BYTES = 16 * 1024 * 1024;
export const DIRECT_BUFFER_MAX_BYTES = 64 * 1024 * 1024;

function bytesToHex(u8) {
  return Array.from(u8, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Compute lowercase hex SHA-256 of an ArrayBuffer / Uint8Array strictly in client RAM.
 */
export async function sha256Hex(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return bytesToHex(new Uint8Array(digest));
}

/**
 * Compute binary SHA-256 Merkle root over an array of 32-byte leaf digests.
 * Single-leaf files yield that leaf's exact SHA-256; multi-leaf levels pair adjacent
 * 32-byte nodes (duplicating an odd trailing node) via WebCrypto SHA-256.
 */
export async function computeSha256MerkleRoot(leaves) {
  if (!Array.isArray(leaves) || leaves.length === 0) {
    const empty = await globalThis.crypto.subtle.digest('SHA-256', new Uint8Array(0));
    return bytesToHex(new Uint8Array(empty));
  }
  let level = leaves;
  const pairBuf = new Uint8Array(64);
  while (level.length > 1) {
    const next = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = i + 1 < level.length ? level[i + 1] : left;
      pairBuf.set(left, 0);
      pairBuf.set(right, 32);
      const digest = await globalThis.crypto.subtle.digest('SHA-256', pairBuf);
      next.push(new Uint8Array(digest));
    }
    level = next;
  }
  return bytesToHex(level[0]);
}

/**
 * Stream any File / Blob (>= 2.60 GB NIST HDF5 safe) using 4-16 MiB `File.slice()` chunks
 * and WebCrypto SHA-256 Merkle leaf hashing with O(chunkBytes) bounded RAM (< 64 MiB delta).
 * Never invokes whole-file `file.arrayBuffer()`.
 */
export async function streamFileSha256Merkle(file, opts = {}) {
  if (!file || typeof file.slice !== 'function' || typeof file.size !== 'number') {
    throw new Error('Expected File/Blob with numeric size and slice()');
  }
  const rawChunk = Number(opts.chunkBytes ?? MERKLE_CHUNK_BYTES);
  const chunkBytes = Math.max(
    MIN_MERKLE_CHUNK_BYTES,
    Math.min(MAX_MERKLE_CHUNK_BYTES, Math.floor(Number.isFinite(rawChunk) ? rawChunk : MERKLE_CHUNK_BYTES))
  );
  const totalBytes = Math.max(0, Math.floor(file.size));
  const totalChunks = Math.max(1, Math.ceil(totalBytes / chunkBytes));
  const collectSmall = Boolean(opts.collectSmallBuffer) && totalBytes <= DIRECT_BUFFER_MAX_BYTES;
  const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;

  const leaves = [];
  let smallParts = collectSmall ? [] : null;
  let magicHex = '';
  let isZip = false;
  let isHdf5 = false;

  if (totalBytes === 0) {
    const emptyDigest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', new Uint8Array(0)));
    leaves.push(emptyDigest);
  } else {
    let chunkIndex = 0;
    for (let offset = 0; offset < totalBytes; offset += chunkBytes) {
      const end = Math.min(totalBytes, offset + chunkBytes);
      const slice = file.slice(offset, end);
      const chunkBuf = await slice.arrayBuffer();
      const u8 = new Uint8Array(chunkBuf);
      if (chunkIndex === 0) {
        magicHex = bytesToHex(u8.subarray(0, Math.min(8, u8.byteLength)));
        isZip = u8.byteLength >= 4 && u8[0] === 0x50 && u8[1] === 0x4b;
        isHdf5 = u8.byteLength >= 4 && u8[0] === 0x89 && u8[1] === 0x48 && u8[2] === 0x44 && u8[3] === 0x46;
        if (isHdf5) smallParts = null;
      }
      const leafDigest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', u8));
      leaves.push(leafDigest);
      if (smallParts) {
        smallParts.push(u8);
      }
      chunkIndex += 1;
      if (onProgress) {
        onProgress({ bytesRead: end, totalBytes, chunkIndex, totalChunks });
      }
    }
  }

  let smallBuffer = null;
  if (smallParts) {
    if (smallParts.length === 1) {
      smallBuffer = smallParts[0];
    } else if (smallParts.length > 1) {
      const merged = new Uint8Array(totalBytes);
      let pos = 0;
      for (const part of smallParts) {
        merged.set(part, pos);
        pos += part.byteLength;
      }
      smallBuffer = merged;
    } else {
      smallBuffer = new Uint8Array(0);
    }
  }

  const merkleRootHex = await computeSha256MerkleRoot(leaves);
  const firstLeafHex = bytesToHex(leaves[0]);
  const lastLeafHex = bytesToHex(leaves[leaves.length - 1]);
  const singleChunkSha256Hex = leaves.length === 1 ? firstLeafHex : null;

  return {
    totalBytes,
    chunkBytes,
    chunkCount: leaves.length,
    merkleRootHex,
    firstLeafHex,
    lastLeafHex,
    singleChunkSha256Hex,
    magicHex,
    isZip,
    isHdf5,
    smallBuffer,
  };
}

/**
 * Bare-metal #![no_std] Rust Wasm (`ui.wasm`) ZIP EOCD/CD/LFH parser + native DecompressionStream('deflate-raw').
 * Zero external libraries, strict CSP compatible, runs 100% in client RAM or Node 22.
 */
export async function parseZipAndExtractEntry(arrayBuffer, entrySuffix = 'bell_open_data.txt') {
  const u8 = arrayBuffer instanceof Uint8Array ? arrayBuffer : new Uint8Array(arrayBuffer);
  const qPtr = uiWasm.query_ptr();
  const bPtr = uiWasm.bulk_ptr(u8.byteLength);
  if (!bPtr) throw new Error('ZIP buffer allocation failed in ui.wasm');
  new Uint8Array(uiWasm.memory.buffer, bPtr, u8.byteLength).set(u8);
  const { written: sufLen } = textEnc.encodeInto(entrySuffix, new Uint8Array(uiWasm.memory.buffer, qPtr, 256));
  const rc = uiWasm.lab_parse_zip(u8.byteLength, sufLen);
  if (rc !== 0) {
    const errs = [
      '',
      'Archive too small to be a valid ZIP file',
      'ZIP End-of-Central-Directory record not found',
      'Malformed ZIP Central Directory header',
      `Entry matching '${entrySuffix}' not found inside ZIP archive`,
      'Malformed ZIP Local File Header',
      'Truncated ZIP entry payload',
    ];
    throw new Error(errs[rc] || `ZIP parse error ${rc}`);
  }
  const out = new Uint32Array(uiWasm.memory.buffer, uiWasm.out_ptr(), 6);
  const [method, compSize, , dataStart, nameStart, nameLen] = out;
  const entryName = textDec.decode(u8.subarray(nameStart, nameStart + nameLen));
  const compBytes = u8.subarray(dataStart, dataStart + compSize);

  let rawBytes;
  if (method === 0) {
    rawBytes = compBytes;
  } else if (method === 8) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('Browser lacks native DecompressionStream(deflate-raw)');
    }
    const ds = new DecompressionStream('deflate-raw');
    const stream = new Blob([compBytes]).stream().pipeThrough(ds);
    rawBytes = new Uint8Array(await new Response(stream).arrayBuffer());
  } else {
    throw new Error(`Unsupported ZIP compression method ${method}`);
  }

  return {
    entryName,
    compressedBytes: compSize,
    uncompressedBytes: rawBytes.byteLength,
    text: textDec.decode(rawBytes),
  };
}

/**
 * Bare-metal #![no_std] Rust Wasm (`ui.wasm`) Hensen 2015 SI Sec. E/I/J/K/N integer heralding filter.
 * Zero per-row JS string splitting: scans raw UTF-8 bytes in Wasm linear memory in <0.3ms.
 */
export function runHensenHeraldingFilter(csvText, spec = DEFAULT_HERALDING_SPEC) {
  const s = { ...DEFAULT_HERALDING_SPEC, ...(spec || {}) };
  const csvBytes = csvText instanceof Uint8Array ? csvText : textEnc.encode(String(csvText || ''));
  const bPtr = uiWasm.bulk_ptr(Math.max(1, csvBytes.byteLength));
  if (!bPtr) throw new Error('CSV buffer allocation failed in ui.wasm');
  if (csvBytes.byteLength) {
    new Uint8Array(uiWasm.memory.buffer, bPtr, csvBytes.byteLength).set(csvBytes);
  }
  const spView = new BigInt64Array(uiWasm.memory.buffer, uiWasm.spec_ptr(), 8);
  spView[0] = BigInt(s.ch0_w1_lo);
  spView[1] = BigInt(s.ch0_w1_hi);
  spView[2] = BigInt(s.ch1_w1_lo);
  spView[3] = BigInt(s.ch1_w1_hi);
  spView[4] = BigInt(s.window_separation_ps);
  spView[5] = BigInt(s.invalid_marker_min_syncs);
  spView[6] = BigInt(s.readout_lo_ns);
  spView[7] = BigInt(s.readout_hi_ns);

  uiWasm.lab_heralding_filter(csvBytes.byteLength);
  const out = new Uint32Array(uiWasm.memory.buffer, uiWasm.out_ptr(), 41);

  const labels = ['(0,0)', '(0,1)', '(1,0)', '(1,1)'];
  const settings = [];
  const cell16 = [];
  let chshS = 0;
  for (let i = 0; i < 4; i++) {
    const sb = 9 + i * 4;
    const same = out[sb];
    const diff = out[sb + 1];
    const wins = out[sb + 2];
    const losses = out[sb + 3];
    const total = same + diff;
    const E = total > 0 ? (same - diff) / total : 0;
    chshS += i === 3 ? -E : E;
    settings.push({ a: i >> 1, b: i & 1, label: labels[i], same, diff, wins, losses, total, E });
    const cb = 25 + i * 4;
    cell16.push({ pp: out[cb], pm: out[cb + 1], mp: out[cb + 2], mm: out[cb + 3] });
  }

  return {
    totalRows: out[0],
    validTrials: out[1],
    rejectedOutOfWindow: out[2],
    rejectedSameChan: out[3],
    rejectedInvalidMarker: out[4],
    rejectedExcite: out[5],
    malformedLines: out[6],
    settings,
    cell16,
    kWins: out[7],
    kLosses: out[1] - out[7],
    chshS,
    matchesPublishedFig4a: out[8] === 1,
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

  if (!settings.length) {
    const none = svgEl('text', { x: (padL + plotW / 2).toFixed(1), y: (padT + plotH / 2).toFixed(1), class: 'lab-svg-lbl', 'text-anchor': 'middle' });
    none.textContent = 'COUNTS NOT IN /lab.json';
    svg.appendChild(none);
  }

  const grpW = plotW / 4;
  const barW = Math.min(34, grpW * 0.32);
  const drawBar = (x, count, cls) => {
    const h = has(count) ? (count / maxVal) * plotH : 0;
    const y = padT + plotH - h;
    if (has(count)) {
      svg.appendChild(svgEl('rect', { x: x.toFixed(1), y: y.toFixed(1), width: barW.toFixed(1), height: Math.max(2, h).toFixed(1), rx: '2', class: cls }));
    }
    const label = svgEl('text', { x: (x + barW / 2).toFixed(1), y: (y - 4).toFixed(1), class: 'lab-svg-val', 'text-anchor': 'middle' });
    label.textContent = plain(count);
    svg.appendChild(label);
  };

  settings.forEach((st, i) => {
    const cx = padL + i * grpW + grpW * 0.5;
    const isAnti = i === 3;
    drawBar(cx - barW - 3, st.same, isAnti ? 'lab-bar-loss' : 'lab-bar-win');
    drawBar(cx + 3, st.diff, isAnti ? 'lab-bar-win' : 'lab-bar-loss');

    const tGrp = svgEl('text', { x: cx.toFixed(1), y: (H - 16).toFixed(1), class: 'lab-svg-lbl', 'text-anchor': 'middle' });
    tGrp.textContent = `${st.label} · n=${plain(st.total)}`;
    svg.appendChild(tGrp);

    const tE = svgEl('text', { x: cx.toFixed(1), y: (H - 4).toFixed(1), class: 'lab-svg-sub', 'text-anchor': 'middle' });
    const correlation = has(st.same, st.diff) ? ratioOf(st.same - st.diff, st.total) : undefined;
    tE.textContent = `E=${fig(correlation, (e) => `${e >= 0 ? '+' : ''}${e.toFixed(3)}`)}`;
    svg.appendChild(tE);
  });

  return svg;
}

/** Pages about one proved result each. Every row needs `lab_<key>.js`, which exports `mountLabPanel`, an icon `lab-<key>` and the tips `lab-tab-<key>` and `lab.<key>.scope`. */
const RESULT_PAGES = Object.freeze([
  { key: 'sixj', label: '16. SU(2) 6j · PENTAGON', badge: 'SU(2) RECOUPLING · PROVED IN LEAN', title: 'Wigner 6j Symbols and the Biedenharn–Elliott Identity' },
  { key: 'foam', label: '17. SPIN FOAM BOUNDARIES', badge: 'BOUNDARY & GLUING · PROVED IN LEAN', title: 'Boundary Spin Networks and Gluing of Finite Spin Foams' },
  { key: 'sprinkle', label: '18. CAUSAL SET SPRINKLINGS', badge: 'FLAT 1+1D MEAN · PROVED IN LEAN', title: 'Mean Benincasa–Dowker Action of Sprinkled Causal Diamonds' },
  { key: 'posets', label: '19. COUNTING PARTIAL ORDERS', badge: 'LEADING ORDER · PROVED IN LEAN', title: 'Labelled Partial Orders: log₂ Pₙ = n²/4 + o(n²)' },
]);

export async function mountLabCockpit(rootEl, hooks = {}) {
  ensureLabCss();
  const { onVerifyProof, onOpenSource, onOpenInIndex, onOpenInGraph, onOpenLive, onSwitchView, getProofMap, initialTab, onTabChange } = hooks;
  rootEl.textContent = '';

  const loadingBanner = domEl('div', 'lab-loading', 'LOADING /lab.json · ZERO DO RPCS · ZERO 4TU BUNDLED…');
  rootEl.appendChild(loadingBanner);

  let manifest = null;
  try {
    let res = await fetch(assetUrl('/lab.json'));
    if (!res.ok) res = await fetch(assetUrl('/data/lab.json'));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    manifest = await res.json();
  } catch (err) {
    loadingBanner.textContent = `Failed to load /lab.json: ${err.message || err}`;
    return null; // not kept: the next visit tries again
  }

  rootEl.textContent = '';

  const firewall = createCausalFirewall(manifest.causal_status || CAUSAL_STATUS.RETROSPECTIVE);
  const published = manifest.published_fig4a || {};
  const horizon = manifest.inference?.fixed_horizon || {};
  const savi = manifest.inference?.anytime_ville || {};
  const provenance = manifest.provenance || {};
  const tcb = manifest.physical_assumptions || {};
  const { win_num: canonWin, loss_num: canonLoss, bet_den: canonDen } = savi;
  const { xi_ub_num: xiNum, xi_ub_den: xiDen } = horizon;
  const { n_trials: nTrials, k_wins: kWins, k_losses: kLosses, chsh_s: chshS, lhv_bound: lhvBound } = published;
  const fig4aSettings = published.settings || [];
  const canReplay = has(canonWin, canonLoss, canonDen, xiNum, xiDen, kWins, kLosses);
  const beatsLhv = has(chshS, lhvBound) && chshS > lhvBound;
  const chshText = `S = ${plain(chshS)} ${beatsLhv ? '>' : has(chshS, lhvBound) ? '≤' : '·'} ${fig(lhvBound, fixed(1))} LHV (2√2 = ${fig(published.tsirelson_bound, fixed(4))})`;
  const pBinom = plain(horizon.p_bound);
  const pVilleBound = fig(savi.p_ville_bound, fixed(4));

  // Dedicated lazy Web Worker for nanoda_lib verification inside Panel 1
  let labVerifySeq = 0;

  // === Top Toolbar ===
  const tip = (el, key) => { if (el && key) el.dataset.tipKey = key; return el; };
  const toolbar = domEl('div', 'lab-toolbar');
  const tbLeft = domEl('div', 'lab-tb-left');
  const tbBadge = domEl('span', 'badge badge-live lab-e4-badge', 'E4 RAW-DATA LAB');
  const tbTitle = tip(domEl('span', 'lab-tb-title', manifest.title || 'Loophole-Free Bell Test'), 'lab.toolbar.title');
  const causalPill = domEl('span', 'pill lab-causal-pill lab-causal-retro', 'CAUSAL: RetrospectiveCanonical');
  causalPill.id = 'lab-causal-pill';
  tbLeft.append(tbBadge, tbTitle, causalPill);

  const tbRight = domEl('div', 'lab-tb-right');
  const btnSource = domEl('button', 'btn btn-xs', 'MICROKERNEL LEAN');
  btnSource.type = 'button';
  btnSource.dataset.leanMod = 'PhysProof.Validation.RawData.MicroKernel';
  btnSource.addEventListener('click', () => {
    if (onOpenSource) onOpenSource('PhysProof.Validation.RawData.MicroKernel');
    else onOpenInIndex?.('PhysProof.Validation.RawData');
  });

  const btnIndex = tip(domEl('button', 'btn btn-xs', 'LEAN MODULES'), 'lab.bell.index_graph');
  btnIndex.type = 'button';
  btnIndex.addEventListener('click', () => onOpenInIndex?.('PhysProof.Validation.RawData'));

  const btnGraph = tip(domEl('button', 'btn btn-xs', 'E4 IN #GRAPH'), 'lab.bell.index_graph');
  btnGraph.type = 'button';
  btnGraph.addEventListener('click', () => onOpenInGraph?.());

  const jsonLink = domEl('a', 'btn btn-xs', 'LAB.JSON ↗');
  jsonLink.id = 'lab-manifest-link';
  jsonLink.href = '/lab.json';
  jsonLink.target = '_blank';
  jsonLink.rel = 'noopener';

  tbRight.append(btnSource, btnIndex, btnGraph, jsonLink);
  toolbar.append(tbLeft, tbRight);

  // === Multi-Lab Suite Tab Strip (#37) ===
  const labTabBar = domEl('div', 'lab-suite-tabs');
  labTabBar.setAttribute('role', 'tablist');
  labTabBar.setAttribute('aria-label', 'PhysProof Experimental Verification Laboratories');
  const labTabsSpec = [
    { id: 'lab-tab-exhibits', key: 'exhibits', icon: 'lab-exhibits', label: 'EXHIBITS · 13 INTERACTIVE', featured: true },
    { id: 'lab-tab-bell', key: 'bell', icon: 'lab-bell', label: '1. HENSEN 2015 BELL TEST (E4)' },
    { id: 'lab-tab-landauer', key: 'landauer', icon: 'lab-landauer', label: '2. LANDAUER CALORIMETER (PP-0027)' },
    { id: 'lab-tab-crypto', key: 'crypto', icon: 'lab-crypto', label: '3. ITS MAC61 CRYPTO (PP-0028)' },
    { id: 'lab-tab-spectral', key: 'spectral', icon: 'lab-spectral', label: '4. SHADOW & SPECTRAL GAP (PP-0032)' },
    { id: 'lab-tab-pi', key: 'pi', icon: 'lab-pi', label: '5. THE π LAB · NORMALITY & BBP' },
    { id: 'lab-tab-quest', key: 'quest', icon: 'lab-quest', label: '6. EMPIRICAL QUEST · 4-WAVE EXPEDITION' },
    { id: 'lab-tab-zeta', key: 'zeta', icon: 'lab-zeta', label: '7. ZETA & CHAOS · DPP & SLOCC' },
    { id: 'lab-tab-v2', key: 'v2', icon: 'lab-v2', label: '8. EMPIRICAL LAB v2 · 5-LENS ATLAS' },
    { id: 'lab-tab-silicon', key: 'silicon', icon: 'lab-silicon', label: '9. SILICON · CIC₀' },
    { id: 'lab-tab-sweep', key: 'sweep', icon: 'lab-sweep', label: '10. GPU SWEEP · RUN RECORD' },
    { id: 'lab-tab-gap', key: 'gap', icon: 'lab-gap', label: '11. UNDECIDABLE SPECTRAL GAP (PP-0253)' },
    { id: 'lab-tab-magic', key: 'magic', icon: 'lab-magic', label: '12. QUANTUM MAGIC · CONTEXTUALITY & FARKAS' },
    { id: 'lab-tab-ym', key: 'ym', icon: 'lab-ym', label: '13. YANG-MILLS & GRIBOV (PP-0254–0256)' },
    { id: 'lab-tab-core', key: 'core', icon: 'soc', label: '14. PROCESSOR WITH A PROOF' },
    ...RESULT_PAGES.map(({ key, label }) => ({ id: `lab-tab-${key}`, key, icon: `lab-${key}`, label })),
  ];
  const V2_LENS_ALIASES = Object.freeze({
    v2: 'campaigns',
    campaigns: 'campaigns',
    bridges: 'bridges',
    omnibus: 'omnibus',
    microlabs: 'micro_labs',
    micro_labs: 'micro_labs',
  });
  const labTabBtns = new Map();
  const labPanels = new Map();
  let activeLabKey = 'bell';
  let activeV2Lens = 'campaigns';
  let activeExhibitSlug = '';
  let exhibitsLabController = null;
  let exhibitsLabPromise = null;
  const exhibitsPanel = domEl('div', 'lab-exhibits-panel');
  exhibitsPanel.id = 'lab-exhibits-panel';
  exhibitsPanel.hidden = true;
  let piLabController = null;
  let piLabLoading = false;
  const piPanel = domEl('div', 'lab-pi-panel');
  piPanel.id = 'lab-pi-panel';
  piPanel.hidden = true;
  let questLabController = null;
  let questLabLoading = false;
  const questPanel = domEl('div', 'lab-quest-panel');
  questPanel.id = 'lab-quest-panel';
  questPanel.hidden = true;
  let zetaLabController = null;
  let zetaLabLoading = false;
  const zetaPanel = domEl('div', 'lab-zeta-panel');
  zetaPanel.id = 'lab-zeta-panel';
  zetaPanel.hidden = true;
  let v2LabController = null;
  let v2LabPromise = null;
  const v2Panel = domEl('div', 'lab-v2-panel');
  v2Panel.id = 'lab-v2-panel';
  v2Panel.hidden = true;
  let siliconLabController = null;
  let siliconLabLoading = false;
  const siliconPanel = domEl('div', 'lab-silicon-panel');
  siliconPanel.id = 'lab-silicon-panel';
  siliconPanel.hidden = true;
  let sweepLabController = null;
  let sweepLabLoading = false;
  const sweepPanel = domEl('div', 'lab-sweep-panel');
  sweepPanel.id = 'lab-sweep-panel';
  sweepPanel.hidden = true;
  let gapLabController = null;
  let gapLabLoading = false;
  const gapPanel = domEl('div', 'lab-gap-panel');
  gapPanel.id = 'lab-gap-panel';
  gapPanel.hidden = true;
  let magicLabController = null;
  let magicLabLoading = false;
  const magicPanel = domEl('div', 'lab-magic-panel');
  magicPanel.id = 'lab-magic-panel';
  magicPanel.hidden = true;
  let ymLabController = null;
  let ymLabLoading = false;
  const ymPanel = domEl('div', 'lab-ym-panel');
  ymPanel.id = 'lab-ym-panel';
  ymPanel.hidden = true;
  let coreLabController = null;
  let coreLabLoading = false;
  const corePanel = domEl('div', 'lab-core-panel');
  corePanel.id = 'lab-core-panel';
  corePanel.hidden = true;
  const resultPages = new Map(RESULT_PAGES.map((page) => {
    const panel = domEl('div', `lab-${page.key}-panel`);
    panel.id = `lab-${page.key}-panel`;
    panel.hidden = true;
    return [page.key, { ...page, panel, controller: null, loading: false }];
  }));

  async function ensurePiLabMounted() {
    if (piLabController || piLabLoading) return;
    piLabLoading = true;
    try {
      const { mountPiLabPanel } = await import(`./lab_pi.js${new URL(import.meta.url).search}`);
      piLabController = await mountPiLabPanel(piPanel, {
        onVerifyProof,
        onOpenSource,
        onOpenInIndex,
        onOpenLive,
        getProofMap,
      });
    } catch (err) {
      piPanel.textContent = `THE π LAB ERR: ${err.message || err}`;
    } finally {
      piLabLoading = false;
    }
  }

  let labViewPaused = false;
  function syncChildLabPause() {
    exhibitsLabController?.setPaused?.(labViewPaused || activeLabKey !== 'exhibits');
    questLabController?.setPaused?.(labViewPaused || activeLabKey !== 'quest');
    zetaLabController?.setPaused?.(labViewPaused || activeLabKey !== 'zeta');
    siliconLabController?.setPaused?.(labViewPaused || activeLabKey !== 'silicon');
    sweepLabController?.setPaused?.(labViewPaused || activeLabKey !== 'sweep');
    gapLabController?.setPaused?.(labViewPaused || activeLabKey !== 'gap');
    magicLabController?.setPaused?.(labViewPaused || activeLabKey !== 'magic');
    ymLabController?.setPaused?.(labViewPaused || activeLabKey !== 'ym');
    coreLabController?.setPaused?.(labViewPaused || activeLabKey !== 'core');
    for (const { key, controller } of resultPages.values()) controller?.setPaused?.(labViewPaused || activeLabKey !== key);
  }

  async function ensureQuestLabMounted() {
    if (questLabController || questLabLoading) return;
    questLabLoading = true;
    try {
      const { mountQuestLabPanel } = await import(`./lab_quest.js${new URL(import.meta.url).search}`);
      questLabController = await mountQuestLabPanel(questPanel, {
        onVerifyProof,
        onOpenSource,
        onOpenInIndex,
        onOpenLive,
      });
      syncChildLabPause();
    } catch (err) {
      questPanel.textContent = `EMPIRICAL QUEST ERR: ${err.message || err}`;
    } finally {
      questLabLoading = false;
    }
  }

  async function ensureZetaLabMounted() {
    if (zetaLabController || zetaLabLoading) return;
    zetaLabLoading = true;
    try {
      const { mountZetaLabPanel } = await import(`./lab_zeta.js${new URL(import.meta.url).search}`);
      zetaLabController = await mountZetaLabPanel(zetaPanel, {
        onVerifyProof,
        onOpenSource,
        onOpenInIndex,
        onOpenLive,
        getProofMap,
      });
      syncChildLabPause();
    } catch (err) {
      zetaPanel.textContent = `ZETA & CHAOS LAB ERR: ${err.message || err}`;
    } finally {
      zetaLabLoading = false;
    }
  }

  async function ensureSiliconLabMounted() {
    if (siliconLabController || siliconLabLoading) return;
    siliconLabLoading = true;
    try {
      const { mountSiliconLabPanel } = await import(`./lab_silicon.js${new URL(import.meta.url).search}`);
      siliconLabController = await mountSiliconLabPanel(siliconPanel, {
        onVerifyProof,
        onOpenSource,
        onOpenInIndex,
        onOpenLive,
        getProofMap,
      });
      syncChildLabPause();
    } catch (err) {
      siliconPanel.textContent = `SILICON CIC₀ LAB ERR: ${err.message || err}`;
    } finally {
      siliconLabLoading = false;
    }
  }

  async function ensureSweepLabMounted() {
    if (sweepLabController || sweepLabLoading) return;
    sweepLabLoading = true;
    try {
      const { mountSweepLabPanel } = await import(`./lab_sweep.js${new URL(import.meta.url).search}`);
      sweepLabController = await mountSweepLabPanel(sweepPanel, {
        onVerifyProof,
        onOpenSource,
        onOpenInIndex,
        onOpenLive,
        getProofMap,
      });
      syncChildLabPause();
    } catch (err) {
      sweepPanel.textContent = `GPU sweep did not load: ${err.message || err}`;
    } finally {
      sweepLabLoading = false;
    }
  }

  async function ensureGapLabMounted() {
    if (gapLabController || gapLabLoading) return;
    gapLabLoading = true;
    try {
      const { mountGapLabPanel } = await import(`./lab_gap.js${new URL(import.meta.url).search}`);
      gapLabController = await mountGapLabPanel(gapPanel, { onOpenSource, onVerifyProof, getProofMap });
      syncChildLabPause();
    } catch (err) {
      gapPanel.textContent = `SPECTRAL GAP LAB ERR: ${err.message || err}`;
    } finally {
      gapLabLoading = false;
    }
  }

  async function ensureMagicLabMounted() {
    if (magicLabController || magicLabLoading) return;
    magicLabLoading = true;
    try {
      const { mountMagicLabPanel } = await import(`./lab_magic.js${new URL(import.meta.url).search}`);
      magicLabController = await mountMagicLabPanel(magicPanel, { onOpenSource, onVerifyProof, getProofMap });
      syncChildLabPause();
    } catch (err) {
      magicPanel.textContent = `QUANTUM MAGIC LAB ERR: ${err.message || err}`;
    } finally {
      magicLabLoading = false;
    }
  }

  async function ensureYmLabMounted() {
    if (ymLabController || ymLabLoading) return;
    ymLabLoading = true;
    try {
      const { mountYmLabPanel } = await import(`./lab_ym.js${new URL(import.meta.url).search}`);
      ymLabController = await mountYmLabPanel(ymPanel, { onOpenSource, onVerifyProof, getProofMap });
      syncChildLabPause();
    } catch (err) {
      ymPanel.textContent = `YANG-MILLS & GRIBOV LAB ERR: ${err.message || err}`;
    } finally {
      ymLabLoading = false;
    }
  }

  async function ensureCoreLabMounted() {
    if (coreLabController || coreLabLoading) return;
    coreLabLoading = true;
    try {
      const { mountCoreLabPanel } = await import(`./lab_core.js${new URL(import.meta.url).search}`);
      coreLabController = await mountCoreLabPanel(corePanel);
      syncChildLabPause();
    } catch (err) {
      corePanel.textContent = `PROCESSOR LAB ERR: ${err.message || err}`;
    } finally {
      coreLabLoading = false;
    }
  }

  async function ensureResultPageMounted(page) {
    if (page.controller || page.loading) return;
    page.loading = true;
    try {
      const { mountLabPanel } = await import(`./lab_${page.key}.js${new URL(import.meta.url).search}`);
      page.controller = await mountLabPanel(page.panel, { onOpenSource });
      syncChildLabPause();
    } catch (err) {
      page.panel.textContent = `LAB ERR (${page.key}): ${err.message || err}`;
    } finally {
      page.loading = false;
    }
  }

  async function ensureExhibitsLabMounted(slug = '') {
    activeExhibitSlug = slug || '';
    if (exhibitsLabController) {
      exhibitsLabController.open?.(activeExhibitSlug);
      syncChildLabPause();
      return;
    }
    if (!exhibitsLabPromise) {
      exhibitsLabPromise = (async () => {
        try {
          const { mountExhibitsPanel } = await import(`./exhibits_ui.js${new URL(import.meta.url).search}`);
          exhibitsLabController = mountExhibitsPanel(exhibitsPanel, {
            assetUrl,
            openLeanViewer: onOpenSource,
            ensureKernelDrawer: (open, k) => { if (open !== false) onVerifyProof?.(k); },
            switchView: (view, sub) => {
              if (view === 'lab') setActiveLab(sub || 'bell', true);
              else onSwitchView?.(view, sub);
            },
            onSlugChange: (nextSlug) => {
              activeExhibitSlug = nextSlug || '';
              if (typeof onTabChange === 'function' && activeLabKey === 'exhibits') {
                onTabChange(activeExhibitSlug ? `exhibits/${activeExhibitSlug}` : 'exhibits');
              }
            },
          });
          syncChildLabPause();
        } catch (err) {
          exhibitsPanel.textContent = `EXHIBITS ERR: ${err.message || err}`;
        } finally {
          exhibitsLabPromise = null;
        }
      })();
    }
    await exhibitsLabPromise;
    exhibitsLabController?.open?.(activeExhibitSlug);
    syncChildLabPause();
  }

  async function ensureV2LabMounted(initialLens = 'campaigns') {
    activeV2Lens = initialLens || 'campaigns';
    if (v2LabController) {
      v2LabController.setLens?.(activeV2Lens);
      return;
    }
    if (!v2LabPromise) {
      v2LabPromise = (async () => {
        try {
          const { mountLabV2Panel } = await import(`./lab_v2.js${new URL(import.meta.url).search}`);
          v2LabController = await mountLabV2Panel(v2Panel, {
            initialLens: activeV2Lens,
            onLensChange: (lensId) => {
              activeV2Lens = lensId;
              syncToolbarForTab('v2');
              if (typeof onTabChange === 'function') {
                const slug = lensId === 'campaigns' ? 'v2' : lensId === 'micro_labs' ? 'v2' : lensId === 'telemetry' ? 'v2' : lensId;
                onTabChange(slug);
              }
            },
            onSwitchLabTab: (tabKey) => setActiveLab(tabKey, true),
            onVerifyProof,
            onOpenSource,
            onOpenInIndex,
          });
        } catch (err) {
          v2Panel.textContent = `EMPIRICAL LAB v2 ERR: ${err.message || err}`;
        } finally {
          v2LabPromise = null;
        }
      })();
    }
    await v2LabPromise;
    v2LabController?.setLens?.(activeV2Lens);
  }

  function syncToolbarForTab(key) {
    const isExhibits = key === 'exhibits';
    const isPi = key === 'pi';
    const isQuest = key === 'quest';
    const isZeta = key === 'zeta';
    const isSilicon = key === 'silicon';
    const isSweep = key === 'sweep';
    const isGap = key === 'gap';
    const isMagic = key === 'magic';
    const isYm = key === 'ym';
    const isCore = key === 'core';
    const resultPage = resultPages.get(key);
    const isV2 = key === 'v2';
    const isLandauer = key === 'landauer';
    const isCrypto = key === 'crypto';
    const isSpectral = key === 'spectral';
    const hideBellCtrls = isExhibits || isPi || isQuest || isZeta || isSilicon || isSweep || isGap || isMagic || isYm || isCore || resultPage || isV2 || isLandauer || isCrypto || isSpectral;
    tbBadge.textContent = isExhibits
      ? 'INTERACTIVE EXHIBITS · 13 DISSECTORS'
      : isPi
      ? 'THE π LAB · 3-RUNG'
      : isQuest
        ? 'EMPIRICAL QUEST · 4-WAVE'
        : isZeta
          ? 'ZETA & CHAOS · CC0-1.0'
          : isSilicon
            ? 'SILICON · CIC₀ (axioms = ∅)'
            : isSweep
              ? 'GPU SWEEP · FINISHED RUN'
              : isGap
              ? 'UNDECIDABILITY · PP-0253'
              : isMagic
                ? 'QUANTUM MAGIC · CIC₀ FARKAS'
                : isYm
                  ? 'YANG-MILLS & GRIBOV · PP-0254–0256'
                  : isCore
                  ? 'RV64IM CIRCUIT · CORE64_CORRECT'
                  : resultPage
                  ? resultPage.badge
                  : isV2
                    ? 'EMPIRICAL LAB v2 · 5-LENS'
                    : isLandauer
                      ? 'THERMODYNAMICS · LANDAUER'
                      : isCrypto
                        ? 'ITS CRYPTO · VERIFIED'
                        : isSpectral
                          ? 'SPECTRAL · LIEB-ROBINSON'
                          : 'E4 RAW-DATA LAB';
    tbTitle.textContent = isExhibits
      ? 'Hands-On Physics, Computation, Silicon & Kernel Dissectors'
      : isPi
      ? 'Equidistribution, Irrationality & the Borel Normality Barrier'
      : isQuest
        ? 'Four-Wave Split-Kernel Expedition (C1–C5 · B1–B4 · room=lab)'
        : isZeta
          ? '1D Fermion Slater DPP, Procrustean SLOCC & Strogatz 7-Perspective Atlas'
          : isSilicon
            ? 'Bit from Electron → It from Bit · SKY130 CMOS & Axiom Archaeology'
            : isSweep
              ? 'Kerr Horizon, FP64 Cosmology & CERN CMS Dimuon Sweep (U1 + U2)'
              : isGap
              ? 'Which Materials Have an Energy Gap? No Program Can Always Tell'
              : isMagic
                ? 'Quantum Contextuality, Stabilizer Polytopes & Pure-CIC₀ Farkas Magic Witnesses'
                : isYm
                  ? 'Constructive Yang-Mills Area Law, FMS Higgs & 3D Singer-Gribov Horizon Observatory'
                  : isCore
                  ? 'Your Program on a Processor That Is Proved Correct'
                  : resultPage
                  ? resultPage.title
                  : isV2
                    ? 'Campaigns E4/E3.5, 4 Measure Bridges & Omnibus Validation Ledger'
                    : isLandauer
                      ? 'Landauer Erasure Calorimeter & PhysProof-SoC CSR merasure Ledger'
                      : isCrypto
                        ? 'Information-Theoretic Cryptography: One-Time Pad, Shamir & LHL'
                        : isSpectral
                          ? 'Symplectic Verlet Shadow Bound & Hastings Exponential Clustering'
                          : (manifest.title || 'Loophole-Free Bell Test');
    tbBadge.dataset.tipKey = isExhibits
      ? 'lab.exhibits.charter'
      : isPi
      ? 'lab.pi.charter'
      : isQuest
        ? 'lab.quest.charter'
        : isZeta
          ? 'lab.zeta.charter'
          : isSilicon
            ? 'lab.silicon.cic0_tier'
            : isSweep
              ? 'lab.sweep.epistemic'
              : isGap
              ? 'lab.gap.scope'
              : isMagic
                ? 'lab.magic.scope'
                : isYm
                  ? 'lab.ym.scope'
                  : isCore
                  ? 'lab.core.scope'
                  : resultPage
                  ? `lab.${key}.scope`
                  : isV2
                    ? 'lab.v2.architecture'
                    : isLandauer
                      ? 'lab.landauer.emin'
                      : isCrypto
                        ? 'lab.crypto.tag'
                        : isSpectral
                          ? 'lab.spectral.shadow'
                          : 'lab.bell.p_binom';
    causalPill.hidden = hideBellCtrls;
    btnSource.hidden = hideBellCtrls;
    btnIndex.hidden = hideBellCtrls;
    btnGraph.hidden = hideBellCtrls;
    jsonLink.hidden = isGap || Boolean(resultPage);
    if (isV2) {
      const shardHref = activeV2Lens === 'omnibus'
        ? '/lab-omnibus.json'
        : activeV2Lens === 'campaigns'
          ? '/lab-campaigns.json'
          : activeV2Lens === 'telemetry'
            ? '/lab-quest.json'
            : '/lab-v2.json';
      jsonLink.href = shardHref;
      jsonLink.textContent = `${shardHref.slice(1).toUpperCase()} ↗`;
    } else {
      jsonLink.href = isExhibits ? '/exhibits.json' : isPi ? '/lab-pi.json' : isQuest ? '/lab-quest.json' : isZeta ? '/lab-zeta.json' : isSilicon ? '/lab-silicon.json' : isSweep ? '/lab-sweep.json' : isMagic ? '/lab-magic.json' : isYm ? '/lab-ym.json' : isCore ? '/core64.json' : '/lab.json';
      jsonLink.textContent = isExhibits ? 'EXHIBITS.JSON ↗' : isPi ? 'LAB-PI.JSON ↗' : isQuest ? 'LAB-QUEST.JSON ↗' : isZeta ? 'LAB-ZETA.JSON ↗' : isSilicon ? 'LAB-SILICON.JSON ↗' : isSweep ? 'LAB-SWEEP.JSON ↗' : isMagic ? 'LAB-MAGIC.JSON ↗' : isYm ? 'LAB-YM.JSON ↗' : isCore ? 'CORE64.JSON ↗' : 'LAB.JSON ↗';
    }
    jsonLink.dataset.tipLive = `Active manifest shard: ${jsonLink.href}`;
  }

  // Phones: the tab row scrolls sideways, so centre the selected tab. Never scrolls the page.
  function revealActiveTab() {
    const b = labTabBtns.get(activeLabKey);
    if (!b || labTabBar.scrollWidth <= labTabBar.clientWidth) return;
    const r = b.getBoundingClientRect();
    const t = labTabBar.getBoundingClientRect();
    labTabBar.scrollLeft += r.left + r.width / 2 - (t.left + t.width / 2);
  }
  document.getElementById('lab-css-link')?.addEventListener('load', revealActiveTab, { once: true });

  // Does nothing for a tab that is there or loading, and tries a tab that failed to load again.
  function mountTab(key) {
    if (key === 'exhibits') ensureExhibitsLabMounted(activeExhibitSlug);
    if (key === 'pi') ensurePiLabMounted();
    if (key === 'quest') ensureQuestLabMounted();
    if (key === 'zeta') ensureZetaLabMounted();
    if (key === 'silicon') ensureSiliconLabMounted();
    if (key === 'sweep') ensureSweepLabMounted();
    if (key === 'gap') ensureGapLabMounted();
    if (key === 'magic') ensureMagicLabMounted();
    if (key === 'ym') ensureYmLabMounted();
    if (key === 'core') ensureCoreLabMounted();
    if (resultPages.has(key)) ensureResultPageMounted(resultPages.get(key));
    if (key === 'v2') ensureV2LabMounted(activeV2Lens);
  }

  function setActiveLab(key, notify = true) {
    const rawKey = String(key || 'bell');
    const isExh = rawKey === 'exhibits' || rawKey.startsWith('exhibits/');
    const exhSlug = rawKey.startsWith('exhibits/') ? rawKey.slice(9) : '';
    const v2LensTarget = Object.prototype.hasOwnProperty.call(V2_LENS_ALIASES, rawKey) ? V2_LENS_ALIASES[rawKey] : null;
    const target = isExh ? 'exhibits' : (v2LensTarget ? 'v2' : (labTabBtns.has(rawKey) ? rawKey : 'bell'));
    activeLabKey = target;
    if (isExh) activeExhibitSlug = exhSlug;
    if (v2LensTarget) activeV2Lens = v2LensTarget;
    for (const [k, b] of labTabBtns.entries()) {
      const on = k === target;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    }
    revealActiveTab();
    for (const [k, panel] of labPanels.entries()) {
      panel.hidden = k !== target;
    }
    syncToolbarForTab(target);
    mountTab(target);
    syncChildLabPause();
    if (notify && typeof onTabChange === 'function') {
      const routeOut = isExh
        ? (activeExhibitSlug ? `exhibits/${activeExhibitSlug}` : 'exhibits')
        : (v2LensTarget && rawKey !== 'v2' ? rawKey : target);
      onTabChange(routeOut);
    }
  }
  for (const t of labTabsSpec) {
    const b = domEl('button', `fbtn lab-suite-tab${t.featured ? ' lab-suite-tab-exhibits' : ''}${t.key === 'bell' ? ' active' : ''}`, t.label);
    b.type = 'button';
    b.id = t.id;
    b.dataset.labIcon = t.icon;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', t.key === 'bell' ? 'true' : 'false');
    b.addEventListener('click', () => setActiveLab(t.key, true));
    labTabBtns.set(t.key, b);
    labTabBar.appendChild(b);
    if (t.featured) {
      const sep = domEl('span', 'lab-tab-sep');
      sep.setAttribute('aria-hidden', 'true');
      labTabBar.appendChild(sep);
    }
  }
  import(assetUrl('./viz_kit.js'))
    .then((vk) => {
      if (!vk?.createObsIcon) return;
      for (const t of labTabsSpec) {
        const b = labTabBtns.get(t.key);
        if (b && !b.querySelector('.lab-tab-ico')) {
          b.prepend(vk.createObsIcon(t.icon, 'lab-tab-ico'));
        }
      }
      revealActiveTab();
    })
    .catch(() => {});

  // === 2x2 Cockpit Grid ===
  const grid = domEl('div', 'lab-grid');

  // ---------------------------------------------------------------------------
  // PANEL 1: Dual Inference & 1-Click nanoda_lib Wasm Verify Card
  // ---------------------------------------------------------------------------
  const p1 = domEl('section', 'lab-card lab-p1');
  p1.setAttribute('aria-label', 'Dual Inference and nanoda_lib Wasm Verification');
  const pMeta = manifest.proof || {};
  const pKb = fig(ratioOf(pMeta.gz_bytes, 1024), fixed(1));
  const pDecls = fig(pMeta.decls_checked);
  const pAxioms = Array.isArray(pMeta.expected_axioms) ? pMeta.expected_axioms : null;
  const pAxDesc = !pAxioms ? 'axioms not in /lab.json' : pAxioms.length ? `${pAxioms.join(', ')} only` : 'pure CIC₀ (0 axioms)';
  const pAxPill = `PP-0035 · ${pAxDesc.toUpperCase().replace('/LAB.JSON', '/lab.json')}`;
  const p1Hdr = tip(domEl('div', 'lab-card-hdr'), 'lab.bell.p_binom');
  p1Hdr.append(
    domEl('span', 'lab-card-title', 'PANEL 1 · DUAL INFERENCE & IN-BROWSER nanoda_lib KERNEL CHECK'),
    domEl('span', 'pill c-pure', pAxPill)
  );

  const dualRow = domEl('div', 'lab-dual-row');

  // Card 1A: Fixed-Horizon Biased Elkouss-Wehner (Headline Primary)
  const ewBox = tip(domEl('div', 'lab-stat-box lab-stat-primary'), 'lab.bell.p_binom');
  ewBox.append(
    domEl('div', 'lab-stat-k', 'HEADLINE FIXED-HORIZON · BIASED ELKOUSS–WEHNER'),
    domEl('div', 'lab-stat-v c-live', `p ≤ ${pBinom}`),
    domEl('div', 'lab-stat-s', `${horizon.method || MISSING} · n=${plain(nTrials)}, k=${plain(kWins)} · τ=${horizon.tau_display || MISSING} · ξ_ub=${plain(xiNum)}/${plain(xiDen)} (Nature reports ${plain(horizon.published_p_value)})`)
  );

  // Card 1B: Honest Anytime-Valid Setting-Conditional Ville (SAVI)
  const villeBox = tip(domEl('div', 'lab-stat-box'), 'lab.bell.p_ville');
  villeBox.append(
    domEl('div', 'lab-stat-k', 'ANYTIME-VALID SAVI · SETTING-CONDITIONAL DYADIC VILLE'),
    domEl('div', 'lab-stat-v c-pure', `W${subscript(nTrials)} ≥ ${plain(savi.wealth_lb)} · p ≤ ${pVilleBound}`),
    domEl('div', 'lab-stat-s', `Admissible symmetric bet (${plain(canonWin)}/${plain(canonDen)}, ${plain(canonLoss)}/${plain(canonDen)}) · ${savi.marginal_skew_blocked_note || MISSING}`)
  );
  dualRow.append(ewBox, villeBox);

  // 1-Click nanoda_lib Wasm Verify Action Bar
  const verifyBar = domEl('div', 'lab-verify-bar');
  const btnVerify = domEl('button', 'btn btn-verify lab-verify-btn', 'VERIFY IN BROWSER (nanoda_lib Wasm)');
  btnVerify.type = 'button';
  btnVerify.id = 'lab-verify-btn';

  const btnDrawer = tip(domEl('button', 'btn btn-xs', 'OPEN IN VERIFY DRAWER'), 'lab.quest.verify_wasm');
  btnDrawer.type = 'button';
  btnDrawer.addEventListener('click', () => onVerifyProof?.(manifest.proof?.key || 'hensen2015_e4'));

  const verifyStatus = domEl('span', 'pill pill-muted', `READY · ${pKb} KB gz · ${pDecls} decls`);
  verifyStatus.id = 'lab-verify-status';
  verifyBar.append(btnVerify, btnDrawer, verifyStatus);

  const verifyOut = tip(domEl('div', 'lab-verify-out'), 'lab.bell.verify_out');
  verifyOut.id = 'lab-verify-out';
  verifyOut.appendChild(
    domEl(
      'div',
      'lab-verify-hint',
      `Click to download ${pMeta.url || '/proof-hensen2015_e4.ndjson.gz'} (${pKb} KB) and typecheck MicroKernel.hensen2015_e4_certificate inside public/kernel.wasm (nanoda_lib 0.4.33).`
    )
  );

  btnVerify.addEventListener('click', async () => {
    const seq = ++labVerifySeq;
    btnVerify.disabled = true;
    verifyStatus.className = 'pill c-sorry';
    verifyStatus.textContent = 'FETCHING kernel.wasm + closure…';
    verifyOut.textContent = '';

    try {
      const { verifyProofInSharedWorker } = await import(assetUrl('/kernel_ui.js'));
      if (seq !== labVerifySeq) return;
      const res = await verifyProofInSharedWorker(
        {
          key: manifest.proof?.key || 'hensen2015_e4',
          url: manifest.proof?.url || '/proof-hensen2015_e4.ndjson.gz',
          decl: manifest.proof?.decl || 'PhysProof.Validation.RawData.MicroKernel.hensen2015_e4_certificate',
        },
        (m) => {
          if (seq !== labVerifySeq) return;
          if (m.type === 'stage') {
            if (m.stage === 'decompressing') {
              verifyStatus.textContent = `DECOMPRESSING ${(m.gzBytes / 1024).toFixed(1)} KB…`;
            } else if (m.stage === 'typechecking') {
              verifyStatus.textContent = `TYPECHECKING ${(m.rawBytes / (1024 * 1024)).toFixed(2)} MB…`;
            }
          } else if (m.type === 'progress') {
            verifyStatus.textContent = `KERNEL ${m.checked}/${m.total} decls…`;
          }
        }
      );
      if (seq !== labVerifySeq) return;
      btnVerify.disabled = false;
      const r = res.report || {};
      const t = res.timings || {};
      const ok = Boolean(res.ok && r.standard_axioms_only);
      if (!res.ok && !res.report) {
        verifyStatus.className = 'pill c-ax';
        verifyStatus.textContent = `ERROR: ${res.error || 'verification failed'}`;
        verifyOut.textContent = '';
        verifyOut.appendChild(domEl('div', 'lab-err-msg', res.error || 'Failed to execute shared kernel worker'));
        return;
      }
      verifyStatus.className = ok ? 'pill c-pure' : 'pill c-ax';
      verifyStatus.textContent = ok
        ? `VERIFIED ✓ · ${plain(t.verifyMs ?? res.ms)} ms · ${fig(r.decls_checked ?? res.decls)} decls`
        : `FAILED · ${r.error || res.error || 'kernel rejection'}`;
      verifyOut.textContent = '';
      const kv = domEl('div', 'lab-kv-grid');
      const rows = [
        ['STATUS', ok ? 'PASS (nanoda_lib 0.4.33)' : 'FAIL', ok ? 'c-pure' : 'c-ax'],
        ['VERIFY TIME', `${plain(t.verifyMs ?? res.ms)} ms${t.totalMs != null ? ` (total ${t.totalMs} ms)` : ''}`, 'c-live'],
        ['DECLS CHECKED', plain(r.decls_checked ?? res.decls), ''],
        ['AXIOMS', Array.isArray(r.axioms) ? `[${r.axioms.join(', ')}]` : '—', 'c-pure'],
        ['STANDARD ONLY', String(Boolean(r.standard_axioms_only)), ok ? 'c-pure' : 'c-ax'],
        ['CLOSURE SIZE', t.gzBytes ? `${(t.gzBytes / 1024).toFixed(1)} KB gz / ${(t.rawBytes / (1024 * 1024)).toFixed(2)} MB raw` : `${pKb} KB gz`, ''],
      ];
      for (const [k, v, cls] of rows) {
        const cell = domEl('div', 'lab-kv-cell');
        cell.append(domEl('span', 'lab-kv-k', k), domEl('span', `lab-kv-v ${cls}`.trim(), v));
        kv.appendChild(cell);
      }
      verifyOut.appendChild(kv);
    } catch (err) {
      if (seq !== labVerifySeq) return;
      btnVerify.disabled = false;
      verifyStatus.className = 'pill c-ax';
      verifyStatus.textContent = `WORKER ERR: ${err?.message || 'load failed'}`;
      verifyOut.textContent = '';
      verifyOut.appendChild(domEl('div', 'lab-err-msg', err?.message || 'Failed to load shared kernel worker'));
    }
  });

  // Negative Controls Strip
  const ncHdr = tip(domEl('div', 'lab-sub-hdr', `${plain(manifest.negative_controls?.length)} KERNEL-PROVED NEGATIVE CONTROLS (PP-0151 · INSIDE CLOSURE)`), 'lab.bell.neg_controls');
  const ncList = domEl('div', 'lab-nc-grid');
  for (const nc of manifest.negative_controls || []) {
    const item = tip(domEl('div', 'lab-nc-item'), 'lab.bell.neg_controls');
    if (nc.decl) item.dataset.tipLive = nc.decl;
    item.append(
      domEl('div', 'lab-nc-lbl', `${nc.decl ? '✓ ' : ''}${nc.label}`),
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

  const p2Hdr = tip(domEl('div', 'lab-card-hdr'), 'lab.bell.fig4a');
  const p2Badge = domEl('span', 'pill c-live', chshText);
  p2Hdr.append(
    domEl('span', 'lab-card-title', 'PANEL 2 · arXiv:1508.05949 FIG. 4a COUNTS & POST-HOC SANDBOX'),
    p2Badge
  );

  // Un-dismissible Watermark Banner (hidden only while status === RetrospectiveCanonical)
  const watermark = tip(domEl('div', 'lab-sandbox-watermark'), 'lab.bell.firewall_states');
  watermark.id = 'lab-sandbox-watermark';
  watermark.hidden = true;
  watermark.setAttribute('role', 'alert');
  watermark.append(
    domEl('span', 'lab-wm-stamp', 'POST-HOC SANDBOX — INVALID FOR E4 INFERENCE'),
    domEl('span', 'lab-wm-note', 'Parameters modified after observing data. All green/cyan E4 inference chrome is stripped until reset to canonical replay.')
  );

  // 8-Bar SVG Chart
  const chartWrap = tip(domEl('div', 'lab-chart-wrap'), 'lab.bell.fig4a');
  chartWrap.appendChild(buildFig4aSvg(fig4aSettings));

  // Interactive Sandbox Controls (Kill Switch K2)
  const sbBox = domEl('div', 'lab-sb-controls');
  sbBox.appendChild(
    tip(
      domEl('div', 'lab-sub-hdr', 'INTERACTIVE SETTING-CONDITIONAL BET EXPLORER (TOUCHING ANY SLIDER LOCKS SANDBOX WATERMARK)'),
      'lab.bell.firewall_states'
    )
  );

  const slRow = domEl('div', 'lab-slider-row');

  const betText = (name, num) => `${name} = ${plain(num)}/${plain(canonDen)} (${fig(ratioOf(num, canonDen), fixed(4))})`;
  const winWrap = tip(domEl('label', 'lab-slider-lbl'), 'lab.bell.p_ville');
  const winValTxt = domEl('span', 'pill', betText('w_win', canonWin));
  const winSlider = document.createElement('input');
  winSlider.type = 'range';
  winSlider.id = 'lab-win-slider';
  winSlider.min = '1024';
  winSlider.max = '1360';
  winSlider.step = '1';
  winSlider.value = String(canonWin);
  winSlider.setAttribute('aria-label', 'Win bet multiplier numerator over 1024');
  winWrap.append(winValTxt, winSlider);

  const lossWrap = tip(domEl('label', 'lab-slider-lbl'), 'lab.bell.p_ville');
  const lossValTxt = domEl('span', 'pill', betText('w_loss', canonLoss));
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

  const sbReadout = tip(domEl('div', 'lab-sb-readout'), 'lab.bell.p_ville');
  sbReadout.id = 'lab-sb-readout';

  const sbBtns = domEl('div', 'lab-sb-btns');
  const btnAttack = domEl('button', 'btn btn-xs lab-btn-warn', 'TEST BLOCKED MARGINAL-SKEW ATTACK');
  btnAttack.type = 'button';
  btnAttack.id = 'lab-marginal-attack-btn';

  const btnReset = domEl('button', 'btn btn-xs', 'RESET TO CANONICAL RETROSPECTIVE REPLAY');
  btnReset.type = 'button';
  btnReset.id = 'lab-sandbox-reset-btn';
  sbBtns.append(btnAttack, btnReset);

  const attackNote = tip(domEl('div', 'lab-attack-note'), 'lab.bell.neg_controls');
  attackNote.id = 'lab-attack-note';
  attackNote.hidden = true;

  for (const control of [winSlider, lossSlider, btnAttack, btnReset]) control.disabled = !canReplay;

  function syncSandboxState(fromUserInteraction = false) {
    if (!canReplay) {
      sbReadout.textContent = 'The bet, its bias bound or the win counts are not in /lab.json, so there is nothing to replay.';
      return;
    }
    if (fromUserInteraction) {
      firewall.markSandboxTouched();
    }
    const wN = Number.parseInt(winSlider.value, 10);
    const lN = Number.parseInt(lossSlider.value, 10);
    winValTxt.textContent = betText('w_win', wN);
    lossValTxt.textContent = betText('w_loss', lN);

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
      p2Badge.textContent = chshText;
      watermark.hidden = true;
    }

    sbReadout.textContent = '';
    if (!adm.admissible) {
      sbReadout.appendChild(
        domEl(
          'div',
          'lab-sb-reject',
          `INADMISSIBLE BET — VIOLATES LHV SUPERMARTINGALE (max E_LHV[W] = ${adm.maxExpectedWealth.toFixed(6)} > 1.0 under τ=${horizon.tau_display || MISSING}). Wealth suppressed.`
        )
      );
    } else {
      const prefix = locked ? '[SANDBOX ONLY · INVALID FOR E4] ' : '[CANONICAL RETROSPECTIVE] ';
      sbReadout.appendChild(
        domEl(
          'div',
          locked ? 'lab-sb-warn' : 'lab-sb-ok',
          `${prefix}Admissible (max E_LHV[W] = ${adm.maxExpectedWealth.toFixed(6)} ≤ 1) · W${subscript(nTrials)} = ${ville.wealth.toFixed(4)} · p_Ville = ${ville.pVille.toFixed(4)}`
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
        `A naive unconditional bet weighting settings by observed (${fig4aSettings.map((s) => plain(s.total)).join(',')}) counts games setting-marginal imbalance rather than violating local realism. MicroKernel.negControl_inadmissible_bet_rejected mathematically blocks it so spurious wealth cannot be claimed.`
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
  const p3Hdr = tip(domEl('div', 'lab-card-hdr'), 'lab.bell.heralding');
  p3Hdr.append(
    domEl('span', 'lab-card-title', 'PANEL 3 · 100% IN-RAM CLIENT-SIDE RAW-DATA VERIFIER'),
    domEl('span', 'pill c-pure', '0 BYTES UPLOADED · ZERO 4TU ON R2')
  );

  const p3Guide = tip(domEl('div', 'lab-drop-guide'), 'lab.bell.heralding');
  const p3Steps = domEl('div', 'lab-p3-steps');
  const dlBtn = tip(domEl('a', 'btn btn-verify lab-dl-btn', 'STEP 1: DOWNLOAD data.zip FROM 4TU (149 KB) ↗'), 'lab.bell.heralding');
  dlBtn.dataset.tipLive = 'TU Delft 4TU.ResearchData · 149 KB · 0 bytes mirrored on R2/Git';
  dlBtn.href = manifest.provenance?.raw_archive_url || 'https://doi.org/10.4121/uuid:6e19e9b2-4a2d-40b5-8dd3-a660bf3c0a31';
  dlBtn.target = '_blank';
  dlBtn.rel = 'noopener';
  const guideTxt = domEl(
    'span',
    'lab-guide-txt',
    'Zero-server-trust design: we intentionally do NOT mirror 4TU raw rows on our CDN (CC0-1.0 vs 4TU Art. 4/9). Fetch data.zip directly from TU Delft (Step 1), then drop it below (Step 2) to verify its exact SHA-256 and reproduce all 8 Fig. 4a counts in browser RAM — or click the 5-row self-test to try ui.wasm immediately.'
  );
  p3Steps.append(dlBtn, guideTxt);
  p3Guide.appendChild(p3Steps);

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
    domEl('div', 'lab-drop-sub', `Expected data.zip SHA-256: ${provenance.expected_zip_sha256 ? `${provenance.expected_zip_sha256.slice(0, 24)}…` : MISSING} · Native DecompressionStream('deflate-raw')`)
  );

  const dropBtns = domEl('div', 'lab-drop-btns');
  const btnSelfTest = domEl('button', 'btn btn-xs', 'RUN SYNTHETIC 5-ROW FILTER SELF-TEST');
  btnSelfTest.type = 'button';
  btnSelfTest.id = 'lab-selftest-btn';
  const btnClearDrop = tip(domEl('button', 'btn btn-xs', 'CLEAR RAM'), 'lab.bell.heralding');
  btnClearDrop.type = 'button';
  dropBtns.append(btnSelfTest, btnClearDrop);

  const dropOut = tip(domEl('div', 'lab-drop-out'), 'lab.bell.drop_out');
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
      ['FIG. 4a BIT-EXACT', res.matchesPublishedFig4a ? `8/8 COUNTS MATCH ✓ (k=${res.kWins}, S=${res.chshS.toFixed(4)})` : `k=${res.kWins}/${res.validTrials} (S=${res.chshS.toFixed(4)})`, res.matchesPublishedFig4a ? 'c-pure' : 'c-sorry'],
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
      const tblWrap = tip(domEl('div', 'tel-tbl-wrap lab-tbl-wrap'), 'lab.bell.fig4a');
      tblWrap.appendChild(tbl);
      dropOut.appendChild(tblWrap);
    }
  }

  function renderStreamMerkleReport(streamRes, metaInfo) {
    dropOut.textContent = '';
    const sum = domEl('div', 'lab-kv-grid');
    const sizeGb = (streamRes.totalBytes / 1e9).toFixed(3);
    const chunkMib = (streamRes.chunkBytes / (1024 * 1024)).toFixed(0);
    const fmtLabel = streamRes.isHdf5
      ? 'HDF5 BINARY (NIST / LARGE ARCHIVE)'
      : streamRes.isZip
        ? 'LARGE ZIP ARCHIVE (>64 MiB STREAM)'
        : 'LARGE RAW STREAM (>64 MiB)';
    const rows = [
      ['INPUT', `${metaInfo.label} (${sizeGb} GB · ${streamRes.totalBytes.toLocaleString('en-US')} B)`, ''],
      ['STREAMING MODE', `File.slice() ${chunkMib} MiB × ${streamRes.chunkCount} chunks · bounded <64 MiB RAM`, 'c-pure'],
      ['SHA-256 MERKLE ROOT', `${streamRes.merkleRootHex.slice(0, 24)}… (${streamRes.chunkCount} leaves)`, 'c-live'],
      ['LEAF 0 / LAST', `${streamRes.firstLeafHex.slice(0, 12)}… / ${streamRes.lastLeafHex.slice(0, 12)}…`, ''],
      ['DETECTED FORMAT', `${fmtLabel} (magic 0x${streamRes.magicHex || '00'})`, 'c-pure'],
      ['IN-RAM ELAPSED', `${metaInfo.elapsedMs.toFixed(1)} ms · 0 bytes uploaded`, 'c-pure'],
    ];
    for (const [k, v, cls] of rows) {
      const cell = domEl('div', 'lab-kv-cell');
      cell.append(domEl('span', 'lab-kv-k', k), domEl('span', `lab-kv-v ${cls}`.trim(), v));
      sum.appendChild(cell);
    }
    dropOut.appendChild(sum);
  }

  async function handleLocalFile(file) {
    if (!file) return;
    dropOut.textContent = '';
    const hint = domEl('div', 'lab-verify-hint', `Streaming ${file.name} (${file.size.toLocaleString('en-US')} B) via 8 MiB File.slice() + WebCrypto SHA-256 Merkle…`);
    dropOut.appendChild(hint);
    const t0 = performance.now();
    try {
      const streamRes = await streamFileSha256Merkle(file, {
        chunkBytes: MERKLE_CHUNK_BYTES,
        collectSmallBuffer: true,
        onProgress: ({ bytesRead, totalBytes, chunkIndex, totalChunks }) => {
          if (totalChunks > 1) {
            const pct = totalBytes > 0 ? ((100 * bytesRead) / totalBytes).toFixed(1) : '100.0';
            hint.textContent = `Streaming ${file.name}: chunk ${chunkIndex}/${totalChunks} (${pct}%) · bounded <64 MiB RAM · 0 B uploaded…`;
          }
        },
      });

      if (!streamRes.smallBuffer || streamRes.isHdf5) {
        renderStreamMerkleReport(streamRes, { label: file.name, elapsedMs: performance.now() - t0 });
        return;
      }

      const u8 = streamRes.smallBuffer;
      const sha = streamRes.singleChunkSha256Hex || (await sha256Hex(u8));
      let text;
      let label = file.name;
      if (streamRes.isZip) {
        const extracted = await parseZipAndExtractEntry(u8, manifest.provenance?.expected_entry_name || 'bell_open_data.txt');
        text = extracted.text;
        label = `${file.name} -> ${extracted.entryName}`;
      } else {
        text = new TextDecoder('utf-8').decode(u8);
      }
      const res = runHensenHeraldingFilter(text, manifest.heralding_spec || DEFAULT_HERALDING_SPEC);
      renderFilterReport(res, {
        label,
        sha256: sha,
        merkleRoot: streamRes.merkleRootHex,
        isZip: streamRes.isZip,
        elapsedMs: performance.now() - t0,
      });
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
  const p4Hdr = tip(domEl('div', 'lab-card-hdr'), 'lab.bell.tcb');
  p4Hdr.append(
    domEl('span', 'lab-card-title', 'PANEL 4 · HONEST TCB & 5-STAGE PROVENANCE BOUNDARY'),
    domEl('span', 'pill c-sorry', `heraldingFilterKernelChecked = ${yesNo(tcb.heralding_filter_kernel_checked)}`)
  );

  const tcbGrid = domEl('div', 'lab-kv-grid');
  const tcbRows = [
    ['heraldingFilterKernelChecked', yesNo(tcb.heralding_filter_kernel_checked), 'c-sorry'],
    ['spacelikeSeparated', `${yesNo(tcb.spacelike_separated)} (${plain(tcb.separation_meters)} m Delft link)`, 'c-pure'],
    ['rngBiasBound (τ)', String(tcb.rng_bias_bound || MISSING), 'c-live'],
    ['fairSamplingScope', String(tcb.fair_sampling_scope || MISSING), ''],
    ['parserSpecHash', String(tcb.parser_spec_hash || MISSING), ''],
    ['zeroBundledRawData', `${yesNo(provenance.zero_bundled_raw_data)} (CC0-1.0 vs 4TU Art. 4/9)`, 'c-pure'],
  ];
  for (const [k, v, cls] of tcbRows) {
    const cell = tip(domEl('div', 'lab-kv-cell'), 'lab.bell.tcb');
    cell.append(domEl('span', 'lab-kv-k', k), domEl('span', `lab-kv-v ${cls}`.trim(), v));
    tcbGrid.appendChild(cell);
  }

  const stageHdr = tip(domEl('div', 'lab-sub-hdr', '5-STAGE END-TO-END PROVENANCE & TRUST CHAIN'), 'lab.bell.provenance');
  const stages = [
    ['1. External Archive (TCB)', `4TU.ResearchData data.zip (SHA-256 ${provenance.expected_zip_sha256 ? `${provenance.expected_zip_sha256.slice(0, 8)}…` : MISSING}), DOI ${provenance.doi || MISSING} — never hosted on R2 or Git.`],
    ['2. Client-RAM Filter (TCB)', `Browser-side integer heralding filter (heraldingFilterKernelChecked = ${yesNo(tcb.heralding_filter_kernel_checked)}): ${fig(provenance.candidate_rows_expected)} rows -> ${fig(provenance.trial_count)} heralded trials.`],
    ['3. Published Aggregates', provenance.published_count_summary || MISSING],
    ['4. Init-Only MicroKernel', `${pDecls} cone declarations, ${pAxDesc}, no Mathlib, no native_decide: exact binomial tail p ≤ ${pBinom} + setting-conditional Ville p ≤ ${pVilleBound}.`],
    ['5. Wasm + Mathlib Bridge', 'In-browser nanoda_lib 0.4.33 typecheck + CI Mathlib BellBridge -> chsh_pointwise (PP-0035, grade := whole).'],
  ];
  const stageList = domEl('ol', 'lab-stage-list');
  for (const [sTitle, sDesc] of stages) {
    const li = tip(domEl('li', 'lab-stage-item'), 'lab.bell.provenance');
    li.append(domEl('span', 'lab-stage-k', sTitle), domEl('span', 'lab-stage-v', sDesc));
    stageList.appendChild(li);
  }

  const firewallNote = tip(
    domEl(
      'div',
      'lab-firewall-box',
      '3-State Causal Firewall: RetrospectiveCanonical (fixed protocol replay on Hensen 2015) · PostHocSandboxInvalid (any interactive parameter edit locks un-dismissible watermark) · ProspectivePreCommitted (reserved for pre-registered hash-committed future runs).'
    ),
    'lab.bell.firewall_states'
  );

  p4.append(p4Hdr, tcbGrid, stageHdr, stageList, firewallNote);

  grid.append(p1, p2, p3, p4);
  labPanels.set('bell', grid);

  // === LAB 2: Landauer Bit-Erasure Calorimeter (PP-0027 · Dual B3+E3) ===
  const landPanel = domEl('div', 'lab-extra-grid');
  landPanel.hidden = true;
  {
    const c1 = domEl('section', 'lab-card');
    const h1 = tip(domEl('div', 'lab-card-hdr'), 'lab.landauer.emin');
    h1.append(domEl('span', 'lab-card-title', 'LANDAUER THERMODYNAMIC CALORIMETER · E_min = N · k_B T ln 2'), domEl('span', 'pill c-pure', 'PP-0027 · DUAL B3+E3'));
    const intro = tip(
      domEl('div', 'lab-verify-hint', 'Every logically irreversible bit erasure (1→0) must dissipate at least k_B T ln 2 joules as heat. Adjust reservoir temperature T and erased bits N to compare against experimental optical-trap calorimeters and PhysProof-SoC hardware CSR merasure.'),
      'lab.landauer.emin'
    );
    const slRow = domEl('div', 'lab-slider-row');
    const tWrap = tip(domEl('label', 'lab-slider-lbl'), 'lab.landauer.temp');
    const tVal = domEl('span', 'pill', 'T = 300 K (room temp)');
    const tSl = document.createElement('input');
    tSl.type = 'range'; tSl.min = '4'; tSl.max = '400'; tSl.step = '1'; tSl.value = '300';
    tWrap.append(tVal, tSl);
    const nWrap = tip(domEl('label', 'lab-slider-lbl'), 'lab.landauer.bits');
    const nVal = domEl('span', 'pill', 'N = 1,000 bits erased');
    const nSl = document.createElement('input');
    nSl.type = 'range'; nSl.min = '0'; nSl.max = '6'; nSl.step = '0.1'; nSl.value = '3';
    nWrap.append(nVal, nSl);
    slRow.append(tWrap, nWrap);
    const kv = domEl('div', 'lab-kv-grid');
    const updateLand = () => {
      const T = Number(tSl.value);
      const N = Math.round(Math.pow(10, Number(nSl.value)));
      tVal.textContent = `T = ${T} K${T <= 10 ? ' (cryo LHe)' : T === 300 ? ' (room temp)' : ''}`;
      nVal.textContent = `N = ${N.toLocaleString('en-US')} bits erased`;
      const calc = computeLandauerHeat(N, T);
      kv.textContent = '';
      for (const [k, v, cls, tk] of [
        ['PER-BIT BOUND (k_B T ln 2)', `${calc.perBitZj.toFixed(4)} zJ/bit`, 'c-live', 'lab.landauer.emin'],
        ['TOTAL MINIMUM HEAT (N bits)', `${calc.totalAj.toFixed(3)} aJ (${calc.totalEv.toFixed(2)} eV)`, 'c-pure', 'lab.landauer.emin'],
        ['SKY130 CMOS EST. (~50 aJ/bit)', `${calc.cmosFj.toFixed(2)} fJ (${calc.cmosRatio.toLocaleString()}× Landauer)`, 'c-sorry', 'lab.landauer.cmos'],
        ['JUN 2014 LAB', LANDAUER_DEFAULTS.labMeasurement, 'c-pure', 'lab.landauer.emin'],
      ]) {
        const cell = tip(domEl('div', 'lab-kv-cell'), tk);
        cell.append(domEl('span', 'lab-kv-k', k), domEl('span', `lab-kv-v ${cls}`.trim(), v));
        kv.appendChild(cell);
      }
    };
    tSl.addEventListener('input', updateLand);
    nSl.addEventListener('input', updateLand);
    updateLand();
    const acts = domEl('div', 'lab-verify-bar');
    const bSrc = domEl('button', 'btn btn-xs', 'OPEN LANDAUER LEAN SOURCE');
    bSrc.type = 'button';
    bSrc.dataset.leanMod = 'PhysProof.Foundations.InformationThermodynamics.LandauerErasure';
    bSrc.addEventListener('click', () => onOpenSource?.('PhysProof.Foundations.InformationThermodynamics.LandauerErasure'));
    const bVer = tip(domEl('button', 'btn btn-xs btn-verify', 'VERIFY LANDAUER RTL IN KERNEL'), 'lab.quest.verify_wasm');
    bVer.dataset.tipLive = 'soc_landauer_zeroize · PhysProof-SoC Landauer RTL closure';
    bVer.type = 'button';
    bVer.addEventListener('click', () => onVerifyProof?.('soc_landauer_zeroize'));
    acts.append(bSrc, bVer);
    c1.append(h1, intro, slRow, kv, acts);
    landPanel.appendChild(c1);
  }
  labPanels.set('landauer', landPanel);

  // === LAB 3: Information-Theoretic Security & F_{2^61-1} MAC61 Lab (PP-0028) ===
  const cryptoPanel = domEl('div', 'lab-extra-grid');
  cryptoPanel.hidden = true;
  {
    const c1 = domEl('section', 'lab-card');
    const h1 = tip(domEl('div', 'lab-card-hdr'), 'lab.crypto.tag');
    h1.append(domEl('span', 'lab-card-title', 'WEGMAN–CARTER MAC61 OVER MERSENNE PRIME F_{2^61−1}'), domEl('span', 'pill c-pure', 'PP-0028 · P=NP-INVARIANT'));
    const intro = tip(
      domEl('div', 'lab-verify-hint', 'Unlike RSA or AES (which assume computational hardness), Wegman–Carter polynomial authentication over p = 2⁶¹ − 1 = 2,305,843,009,213,693,951 gives an exact information-theoretic forgery bound ε ≤ 1/p even against an unbounded adversary.'),
      'lab.crypto.tag'
    );
    const inputs = domEl('div', 'lab-slider-row');
    const mkNum = (lbl, val, tk) => {
      const w = tip(domEl('label', 'lab-slider-lbl'), tk);
      w.appendChild(domEl('span', 'pill', lbl));
      const inp = document.createElement('input');
      inp.type = 'text'; inp.className = 'log-search-in'; inp.value = String(val);
      w.appendChild(inp);
      return { w, inp };
    };
    const fK1 = mkNum('SECRET KEY k₁ (mod p)', '7', 'lab.crypto.keys');
    const fK2 = mkNum('ONE-TIME PAD k₂ (mod p)', '13', 'lab.crypto.keys');
    const fMsg = mkNum('MESSAGE BLOCK m (mod p)', '42', 'lab.crypto.msg');
    inputs.append(fK1.w, fK2.w, fMsg.w);
    const kv = domEl('div', 'lab-kv-grid');
    const P61 = (1n << 61n) - 1n;
    const updateMac = () => {
      const [k1, k2, msg] = [fK1, fK2, fMsg].map(({ inp }) => inp.value.replace(/\D/g, ''));
      const tag = k1 && k2 && msg ? (BigInt(k1) * BigInt(msg) + BigInt(k2)) % P61 : undefined;
      kv.textContent = '';
      for (const [k, v, cls, tk] of [
        ['COMPUTED TAG (k₁·m + k₂ mod p)', tag === undefined ? MISSING : `${tag} (0x${tag.toString(16)})`, 'c-pure', 'lab.crypto.tag'],
        ['EXACT FORGERY BOUND ε', '≤ 1 / (2⁶¹ − 1) ≈ 4.3368 × 10⁻¹⁹ (unconditional)', 'c-live', 'lab.crypto.tag'],
        ['BRANCHLESS RTL FOLD', 'Single-cycle Mersenne fold (hi + lo) proved in pp_mac61_unit', 'c-pure', 'lab.crypto.rtl'],
        ['SHANNON / rANS BOUND', 'SourceCoding.lean (B3) · zero computational axioms', '', 'lab.crypto.rtl'],
      ]) {
        const cell = tip(domEl('div', 'lab-kv-cell'), tk);
        cell.append(domEl('span', 'lab-kv-k', k), domEl('span', `lab-kv-v ${cls}`.trim(), v));
        kv.appendChild(cell);
      }
    };
    fK1.inp.addEventListener('input', updateMac);
    fK2.inp.addEventListener('input', updateMac);
    fMsg.inp.addEventListener('input', updateMac);
    updateMac();
    const acts = domEl('div', 'lab-verify-bar');
    const bSrc = domEl('button', 'btn btn-xs', 'OPEN SOURCE CODING LEAN');
    bSrc.type = 'button';
    bSrc.dataset.leanMod = 'PhysProof.Foundations.InformationTheory.SourceCoding';
    bSrc.addEventListener('click', () => onOpenSource?.('PhysProof.Foundations.InformationTheory.SourceCoding'));
    const bVer = tip(domEl('button', 'btn btn-xs btn-verify', 'VERIFY MAC61 BOUND IN KERNEL'), 'lab.crypto.rtl');
    bVer.dataset.tipLive = 'leanos_wc_poly_bound · Wegman-Carter MAC61 over F_{2^61-1}';
    bVer.type = 'button';
    bVer.addEventListener('click', () => onVerifyProof?.('leanos_wc_poly_bound'));
    acts.append(bSrc, bVer);
    c1.append(h1, intro, inputs, kv, acts);
    cryptoPanel.appendChild(c1);

    // Arena 2: Quantum-to-PQC-to-Silicon Vertical Crypto & pp_ct_mul_ctrl Side-Channel Mutant Battle
    const c2 = domEl('section', 'lab-card');
    c2.id = 'lab-crypto-arena2';
    const h2 = tip(domEl('div', 'lab-card-hdr'), 'lab.crypto.rtl');
    h2.append(
      domEl('span', 'lab-card-title', 'ARENA 2 · RÉNYI-α PA (h15 DISCHARGED) + ML-KEM-768 + PP_CT_MUL_CTRL MUTANT BATTLE'),
      domEl('span', 'pill c-live', 'PP-0233 · PP-0039')
    );
    const intro2 = tip(
      domEl(
        'div',
        'lab-verify-hint',
        'End-to-end L6 → L4 → L2 vertical crypto stack: i.i.d. tensor-power Rényi chain rule discharging Dupuis h15 (RenyiPrivacyAmplification.lean), RV64IM ML-KEM-768 constant-time NTT/Montgomery/Barrett (Q=3329, QINV=3327, BARRETT_V=20159), and fixed 4-cycle pp_ct_mul_ctrl next to three RTL mutants that leak through their timing.'
      ),
      'lab.crypto.rtl'
    );

    const a2Inputs = domEl('div', 'lab-slider-row');
    const fN = mkNum('BLOCKLENGTH n', '512', 'lab.crypto.tag');
    const fF = mkNum('RATE f', '0.90', 'lab.crypto.tag');
    const fV = mkNum('VARIANCE V', '1.20', 'lab.crypto.tag');
    const fR = mkNum('KEY RATE R', '0.50', 'lab.crypto.tag');
    const fQ = mkNum('EVENT PROB q', '0.95', 'lab.crypto.tag');
    a2Inputs.append(fN.w, fF.w, fV.w, fR.w, fQ.w);

    const a2Kv = domEl('div', 'lab-kv-grid');
    const updateRenyi = () => {
      // An empty field or a value out of range gives a dash, not the result for some other value.
      const entered = ({ inp }, inRange = Number.isFinite) => (inp.value.trim() && inRange(Number(inp.value)) ? Number(inp.value) : NaN);
      const n = entered(fN, (x) => x >= 1);
      const V = entered(fV, (x) => x > 0);
      const q = entered(fQ, (x) => x > 0 && x <= 1);
      const rates = entered(fF) - entered(fR);
      const gap = rates > 0 ? rates : NaN;
      const alpha = 1 + (2 * gap) / (V * V);
      const regime = alpha <= 2 ? '1 < α ≤ 2 VALID' : 'REQUIRES f−R ≤ V²/2';
      const log2Bound = 1 - (n * (gap / V) ** 2) / 2;
      const penalty = (alpha / (alpha - 1)) * Math.log2(1 / q);
      // A double ends near 2^-1074, so smaller bounds are given as a power of ten.
      const inTens = (x) => (x > -1000 ? (2 ** x).toExponential(2) : `10^(${(x * Math.log10(2)).toFixed(1)})`);
      a2Kv.textContent = '';
      for (const [k, v, cls, tk] of [
        ['OPTIMAL RÉNYI α* = 1 + 2(f−R)/V²', fig(alpha, (a) => `${a.toFixed(4)} (${regime})`), alpha <= 2 ? 'c-pure' : 'c-ax', 'lab.crypto.tag'],
        ['DUPUIS i.i.d. ERROR BOUND (h15 DISCHARGED)', fig(log2Bound, (x) => `≤ 2^(${x.toFixed(2)}) ≈ ${inTens(x)}`), 'c-live', 'lab.crypto.tag'],
        ['CONDITIONED EVENT PENALTY −(α/(α−1))log₂(1/q)', fig(penalty, (bits) => `−${bits.toFixed(3)} bits (exact substate chain rule)`), 'c-pure', 'lab.crypto.tag'],
        ['ML-KEM-768 + MAC61 SPEC PARITY', 'Q=3329 · QINV=3327 · BARRETT_V=20159 · P61=2⁶¹−1', 'c-pure', 'lab.crypto.rtl'],
      ]) {
        const cell = tip(domEl('div', 'lab-kv-cell'), tk);
        cell.append(domEl('span', 'lab-kv-k', k), domEl('span', `lab-kv-v ${cls}`.trim(), v));
        a2Kv.appendChild(cell);
      }
    };
    for (const f of [fN, fF, fV, fR, fQ]) f.inp.addEventListener('input', updateRenyi);
    updateRenyi();

    const battleBar = domEl('div', 'lab-verify-bar');
    const battleTitle = domEl('span', 'pill c-live', 'PP_CT_MUL_CTRL SIDE-CHANNEL MUTANT ARENA');
    const battleSel = document.createElement('select');
    battleSel.className = 'log-search-in';
    battleSel.id = 'lab-crypto-mutant-select';
    battleSel.setAttribute('aria-label', 'Select pp_ct_mul_ctrl timing mutant');
    const MUTANT_SCENARIOS = [
      {
        id: 'M1_Mutant11',
        label: 'M1 (Mutant11): rs1 == 0 Early-Exit Bypass',
        secretA: 'rs1=0x0, rs2=0x7',
        secretB: 'rs1=0x1, rs2=0x7',
        leakCycle: 0,
        cleanTrace: 'cyc 0→1→2→3→0 · stall=[1,1,1,0] · done=[0,0,0,1] · early_exit=[0,0,0,0]',
        mutantTraceA: 'cyc 0→0 · early_exit_en=1 · mul_done=1 · mul_stall=0 (1-cycle leak!)',
        mutantTraceB: 'cyc 0→1→2→3→0 · early_exit_en=0 · mul_done=0 · mul_stall=1 (4 cycles)',
        theorem: 'PhysProofSoC.CtMulMutantArena.mutant1_rs1_zero_leaks_timing',
      },
      {
        id: 'M2_Mutant12',
        label: 'M2 (Mutant12): rs2 == 0 Fast-Path Stall Drop',
        secretA: 'rs1=0x7, rs2=0x0',
        secretB: 'rs1=0x7, rs2=0x1',
        leakCycle: 0,
        cleanTrace: 'cyc 0→1→2→3→0 · stall=[1,1,1,0] · done=[0,0,0,1] · early_exit=[0,0,0,0]',
        mutantTraceA: 'cyc 0→0 · mul_stall=0 · next_cycle_cnt=0 (stall dropped on rs2==0!)',
        mutantTraceB: 'cyc 0→1→2→3→0 · mul_stall=1 · next_cycle_cnt=1 (4 cycles)',
        theorem: 'PhysProofSoC.CtMulMutantArena.mutant2_rs2_zero_leaks_timing',
      },
      {
        id: 'M3_Mutant13',
        label: 'M3 (Mutant13): rs1[63] == 0 MSB 2-Cycle Skip',
        secretA: 'rs1=0x0000_0000_0000_0000 (MSB=0)',
        secretB: 'rs1=0x8000_0000_0000_0000 (MSB=1)',
        leakCycle: 1,
        cleanTrace: 'cyc 0→1→2→3→0 · stall=[1,1,1,0] · done=[0,0,0,1] · early_exit=[0,0,0,0]',
        mutantTraceA: 'cyc 0→1→0 · mul_done=1 @ cyc=1 · next_cycle_cnt=0 (2-cycle MSB leak!)',
        mutantTraceB: 'cyc 0→1→2→3→0 · mul_done=0 @ cyc=1 · next_cycle_cnt=2 (4 cycles)',
        theorem: 'PhysProofSoC.CtMulMutantArena.mutant3_msb_branch_leaks_timing',
      },
    ];
    for (const sc of MUTANT_SCENARIOS) {
      const opt = document.createElement('option');
      opt.value = sc.id;
      opt.textContent = sc.label;
      battleSel.appendChild(opt);
    }
    battleBar.append(battleTitle, battleSel);

    const battleKv = domEl('div', 'lab-kv-grid');
    battleKv.id = 'lab-crypto-mutant-battle';
    const updateBattle = () => {
      const sc = MUTANT_SCENARIOS.find((x) => x.id === battleSel.value) || MUTANT_SCENARIOS[0];
      battleKv.textContent = '';
      for (const [k, v, cls, tk] of [
        ['CLEAN PP_CT_MUL_CTRL (BOTH SECRETS)', sc.cleanTrace, 'c-pure', 'lab.crypto.rtl'],
        [`MUTANT TRACE A (${sc.secretA})`, sc.mutantTraceA, 'c-ax', 'lab.crypto.rtl'],
        [`MUTANT TRACE B (${sc.secretB})`, sc.mutantTraceB, 'c-live', 'lab.crypto.rtl'],
        ['KERNEL REFUTATION WITNESS', `${sc.theorem} (diverges @ cyc=${sc.leakCycle})`, 'c-pure', 'lab.crypto.rtl'],
      ]) {
        const cell = tip(domEl('div', 'lab-kv-cell'), tk);
        cell.append(domEl('span', 'lab-kv-k', k), domEl('span', `lab-kv-v ${cls}`.trim(), v));
        battleKv.appendChild(cell);
      }
    };
    battleSel.addEventListener('change', updateBattle);
    updateBattle();

    const acts2 = domEl('div', 'lab-verify-bar');
    const bRenyi = domEl('button', 'btn btn-xs', 'OPEN RENYI PA LEAN');
    bRenyi.type = 'button';
    bRenyi.dataset.leanMod = 'PhysProof.Foundations.QuantumCrypto.RenyiPrivacyAmplification';
    bRenyi.addEventListener('click', () => onOpenSource?.('PhysProof.Foundations.QuantumCrypto.RenyiPrivacyAmplification'));
    const bCtMul = tip(domEl('button', 'btn btn-xs btn-verify', 'VERIFY PP_CT_MUL_CTRL IN KERNEL'), 'lab.crypto.rtl');
    bCtMul.dataset.tipLive = 'soc_rtl_ir_ct_mul · pp_ct_mul_ctrl operand-independent 4-cycle RTL AST';
    bCtMul.type = 'button';
    bCtMul.addEventListener('click', () => onVerifyProof?.('soc_rtl_ir_ct_mul'));
    const bSoc = domEl('button', 'btn btn-xs', 'OPEN #SOC MUTANT ARENA');
    bSoc.type = 'button';
    bSoc.addEventListener('click', () => {
      if (typeof location !== 'undefined') location.hash = '#soc';
    });
    acts2.append(bRenyi, bCtMul, bSoc);
    c2.append(h2, intro2, a2Inputs, a2Kv, battleBar, battleKv, acts2);
    cryptoPanel.appendChild(c2);
  }
  labPanels.set('crypto', cryptoPanel);

  // === LAB 4: Symplectic Shadow Hamiltonian & Spectral Gap Lab (PP-0016 / PP-0032) ===
  const specPanel = domEl('div', 'lab-extra-grid');
  specPanel.hidden = true;
  {
    const c1 = domEl('section', 'lab-card');
    const h1 = tip(domEl('div', 'lab-card-hdr'), 'lab.spectral.shadow');
    h1.append(domEl('span', 'lab-card-title', 'EXACT SHADOW HAMILTONIAN & SPECTRAL GAP CALCULATOR'), domEl('span', 'pill c-live', 'PP-0016 · PP-0032'));
    const intro = tip(
      domEl('div', 'lab-verify-hint', 'Explore the exact kernel-proved modified (shadow) Hamiltonian H̃_HO of Störmer–Verlet versus explicit Euler geometric blowup (1 + h²ω²)^k, plus Hastings exponential correlation length ξ = v_LR / Δ.'),
      'lab.spectral.shadow'
    );
    const slRow = domEl('div', 'lab-slider-row');
    const hWrap = tip(domEl('label', 'lab-slider-lbl'), 'lab.spectral.step');
    const hLbl = domEl('span', 'pill', 'step h = 0.35');
    const hSl = document.createElement('input');
    hSl.type = 'range'; hSl.min = '0.05'; hSl.max = '1.95'; hSl.step = '0.05'; hSl.value = '0.35';
    hWrap.append(hLbl, hSl);
    const gWrap = tip(domEl('label', 'lab-slider-lbl'), 'lab.spectral.gap');
    const gLbl = domEl('span', 'pill', 'spectral gap Δ = 0.50');
    const gSl = document.createElement('input');
    gSl.type = 'range'; gSl.min = '0.05'; gSl.max = '2.00'; gSl.step = '0.05'; gSl.value = '0.50';
    gWrap.append(gLbl, gSl);
    slRow.append(hWrap, gWrap);
    const kv = domEl('div', 'lab-kv-grid');
    const updateSpec = () => {
      const h = Number(hSl.value);
      const gap = Number(gSl.value);
      hLbl.textContent = `step h = ${h.toFixed(2)} (stability boundary h < 2.00)`;
      gLbl.textContent = `spectral gap Δ = ${gap.toFixed(2)} (ξ = 2/Δ)`;
      const hw2 = h * h;
      const denom = 1 - hw2 / 4;
      const shadowBound = denom > 0 ? (hw2 / (4 * denom)) : Infinity;
      const euler100 = Math.pow(1 + hw2, 100);
      const xi = 2 / gap;
      kv.textContent = '';
      for (const [k, v, cls, tk] of [
        ['VERLET SHADOW BOUND |H_k−H₀|/H₀', denom > 0 ? `≤ ${(shadowBound * 100).toFixed(2)}% FOR ALL k ∈ ℕ` : 'UNSTABLE (|hω| ≥ 2)', denom > 0 ? 'c-pure' : 'c-ax', 'lab.spectral.shadow'],
        ['EXPLICIT EULER @ k=100 STEPS', `${euler100 > 1e6 ? euler100.toExponential(2) : euler100.toFixed(1)}× H₀ (blowup!)`, 'c-ax', 'lab.spectral.shadow'],
        ['CORRELATION LENGTH ξ (v_LR=2)', `${xi.toFixed(2)} lattice sites (decay ~ e^{-r/${xi.toFixed(2)}})`, 'c-live', 'lab.spectral.hastings'],
        ['KERNEL VERIFIED CLOSURES', 'verletHO_shadow_iterate_kernel & explicitEulerHO_energy_iterate_kernel', 'c-pure', 'lab.spectral.shadow'],
      ]) {
        const cell = tip(domEl('div', 'lab-kv-cell'), tk);
        cell.append(domEl('span', 'lab-kv-k', k), domEl('span', `lab-kv-v ${cls}`.trim(), v));
        kv.appendChild(cell);
      }
    };
    hSl.addEventListener('input', updateSpec);
    gSl.addEventListener('input', updateSpec);
    updateSpec();
    const acts = domEl('div', 'lab-verify-bar');
    const bSrc = domEl('button', 'btn btn-xs', 'OPEN SYMPLECTIC LEAN');
    bSrc.type = 'button';
    bSrc.dataset.leanMod = 'PhysProof.Physics.Classical.Symplectic.ShadowHamiltonian';
    bSrc.addEventListener('click', () => onOpenSource?.('PhysProof.Physics.Classical.Symplectic.ShadowHamiltonian'));
    const bVer = tip(domEl('button', 'btn btn-xs btn-verify', 'VERIFY SHADOW IN KERNEL'), 'lab.spectral.shadow');
    bVer.dataset.tipLive = 'symplectic_verlet_shadow · verletHO_shadow_iterate_kernel';
    bVer.type = 'button';
    bVer.addEventListener('click', () => onVerifyProof?.('symplectic_verlet_shadow'));
    acts.append(bSrc, bVer);
    c1.append(h1, intro, slRow, kv, acts);
    specPanel.appendChild(c1);
  }
  labPanels.set('exhibits', exhibitsPanel);
  labPanels.set('spectral', specPanel);
  labPanels.set('pi', piPanel);
  labPanels.set('quest', questPanel);
  labPanels.set('zeta', zetaPanel);
  labPanels.set('v2', v2Panel);
  labPanels.set('silicon', siliconPanel);
  labPanels.set('sweep', sweepPanel);
  labPanels.set('gap', gapPanel);
  labPanels.set('magic', magicPanel);
  labPanels.set('ym', ymPanel);
  labPanels.set('core', corePanel);
  for (const { key, panel } of resultPages.values()) labPanels.set(key, panel);

  rootEl.append(toolbar, labTabBar, exhibitsPanel, grid, landPanel, cryptoPanel, specPanel, piPanel, questPanel, zetaPanel, v2Panel, siliconPanel, sweepPanel, gapPanel, magicPanel, ymPanel, corePanel, ...[...resultPages.values()].map(({ panel }) => panel));
  setActiveLab(initialTab || 'bell', false);

  return {
    setLabTab(key) {
      setActiveLab(key, false);
    },
    getActiveLab() {
      return activeLabKey;
    },
    setPaused(nextPaused) {
      labViewPaused = Boolean(nextPaused);
      if (!labViewPaused) mountTab(activeLabKey);
      syncChildLabPause();
    },
    destroy() {
      if (exhibitsLabController) {
        exhibitsLabController.destroy?.();
        exhibitsLabController = null;
      }
      if (piLabController) {
        piLabController.destroy?.();
        piLabController = null;
      }
      if (questLabController) {
        questLabController.destroy?.();
        questLabController = null;
      }
      if (zetaLabController) {
        zetaLabController.destroy?.();
        zetaLabController = null;
      }
      if (v2LabController) {
        v2LabController.destroy?.();
        v2LabController = null;
      }
      if (siliconLabController) {
        siliconLabController.destroy?.();
        siliconLabController = null;
      }
      if (sweepLabController) {
        sweepLabController.destroy?.();
        sweepLabController = null;
      }
      if (gapLabController) {
        gapLabController.destroy?.();
        gapLabController = null;
      }
      if (magicLabController) {
        magicLabController.destroy?.();
        magicLabController = null;
      }
      if (ymLabController) {
        ymLabController.destroy?.();
        ymLabController = null;
      }
      labVerifySeq++;
    },
  };
}
