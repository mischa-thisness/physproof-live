// PhysProof Live — Lazy-Loaded Track 3 v1 Raw-Data Experimental Verification Cockpit (#lab)
// Zero cold-boot bytes on / · Zero DO RPCs · Zero /lab.wasm (reuses ui.wasm + kernel.wasm) · Zero 4TU bytes on R2/Git · Strict CSP.
const { loadUiWasm } = await import(`./ui_wasm.js${new URL(import.meta.url).search}`);
const { LANDAUER_DEFAULTS, LANDAUER_SKY130_J_PER_BIT, computeLandauerHeat } = await import(`./landauer_calc.js${new URL(import.meta.url).search}`);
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

// Synthetic 6-row self-test fixture (zero 4TU data — fabricated timestamps: 2 valid rows, then one row each for out-of-window, same-chan, invMarker and exc)
export const SYNTHETIC_SELF_TEST_CSV = [
  '2026-01-01 00:00:00,1,1,5450000,0,5700000,1,0,0,100,100,12000,12100,0,0,0,0',
  '2026-01-01 00:00:01,1,1,5450000,1,5700000,0,1,1,100,100,12000,5000,0,0,300,0',
  '2026-01-01 00:00:02,1,1,5400000,0,5700000,1,0,1,100,100,12000,12000,0,0,0,0',
  '2026-01-01 00:00:03,1,1,5450000,0,5700000,0,1,0,100,100,12000,12000,0,0,0,0',
  '2026-01-01 00:00:04,1,1,5450000,0,5700000,1,0,1,100,100,12000,12000,0,0,100,0',
  '2026-01-01 00:00:05,1,1,5450000,0,5700000,1,0,1,100,100,12000,12000,1,0,0,0',
].join('\n');

/** Key and value rows. Each row: key, value, tone class, rollover key. */
function fillKv(grid, rows) {
  grid.replaceChildren(...rows.map(([k, v, cls = '', tipKey = '']) => {
    const cell = domEl('div', 'lab-kv-cell');
    if (tipKey) cell.dataset.tipKey = tipKey;
    cell.append(domEl('span', 'lab-kv-k', k), domEl('span', `lab-kv-v ${cls}`.trim(), v));
    return cell;
  }));
}

/** A chart drawn at its real width, so that its text keeps the size of the page's text on every screen. */
function liveChart(label, height, draw) {
  const wrap = domEl('div', 'lab-chart-wrap');
  const svg = svgEl('svg', { class: 'lab-plot-svg', height, role: 'img', 'aria-label': label });
  wrap.appendChild(svg);
  let width = 640;
  const redraw = () => {
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.textContent = '';
    draw(svg, width, height);
  };
  redraw();
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(([entry]) => {
      const next = Math.round(entry.contentRect.width);
      if (next > 0 && next !== width) {
        width = next;
        redraw();
      }
    }).observe(wrap);
  }
  return { wrap, redraw };
}

function svgText(svg, x, y, text, cls = 'lab-svg-axis', anchor = 'start') {
  const node = svgEl('text', { x: x.toFixed(1), y: y.toFixed(1), class: cls, 'text-anchor': anchor });
  node.textContent = text;
  svg.appendChild(node);
}

/** Draws grid, ticks and axis titles. Returns the scales. Ticks: [value, label]. */
function plotAxes(svg, W, H, { x, y, xTicks, yTicks, xTitle, yTitle, left = 48, bottom = 40 }) {
  const box = { l: left, r: W - 14, t: 26, b: H - bottom };
  const X = (v) => box.l + ((v - x[0]) / (x[1] - x[0])) * (box.r - box.l);
  const Y = (v) => box.b - ((v - y[0]) / (y[1] - y[0])) * (box.b - box.t);
  for (const [v, text] of yTicks) {
    svg.appendChild(svgEl('line', { x1: box.l, x2: box.r, y1: Y(v).toFixed(1), y2: Y(v).toFixed(1), class: 'lab-svg-grid' }));
    svgText(svg, box.l - 6, Y(v) + 4, text, 'lab-svg-axis', 'end');
  }
  for (const [v, text] of xTicks) {
    svg.appendChild(svgEl('line', { x1: X(v).toFixed(1), x2: X(v).toFixed(1), y1: box.b, y2: box.b + 4, class: 'lab-svg-tick' }));
    svgText(svg, X(v), box.b + 17, text, 'lab-svg-axis', 'middle');
  }
  svg.appendChild(svgEl('line', { x1: box.l, x2: box.r, y1: box.b, y2: box.b, class: 'lab-svg-tick' }));
  svgText(svg, 0, 12, yTitle);
  if (xTitle) svgText(svg, box.r, H - 6, xTitle, 'lab-svg-axis', 'end');
  return { X, Y, box };
}

function plotLine(svg, points, cls) {
  svg.appendChild(svgEl('polyline', { points: points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' '), class: `lab-svg-line ${cls}` }));
}

function plotDot(svg, x, y, cls) {
  svg.appendChild(svgEl('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: 4, class: cls }));
}

function drawFig4a(svg, W, H, settings) {
  const narrow = W < 460;
  const { X, Y, box } = plotAxes(svg, W, H, {
    x: [0, 4], y: [0, 70], xTicks: [], yTicks: [0, 20, 40, 60].map((v) => [v, String(v)]),
    yTitle: W < 330 ? 'trials, E below' : 'trials', left: 30, bottom: narrow ? 74 : 58,
  });
  if (!settings.length) {
    svgText(svg, X(2), Y(35), 'COUNTS NOT IN /lab.json', 'lab-svg-lbl', 'middle');
    return;
  }
  svgText(svg, box.r, 12, 'win', 'lab-svg-sub', 'end');
  svgText(svg, box.r - 34, 12, 'loss ·', 'lab-svg-axis', 'end');
  const grpW = X(1) - X(0);
  const barW = Math.min(48, grpW * 0.32);
  const drawBar = (x, count, cls) => {
    const y = Y(has(count) ? count : 0);
    if (has(count)) {
      svg.appendChild(svgEl('rect', { x: x.toFixed(1), y: Math.min(y, box.b - 2).toFixed(1), width: barW.toFixed(1), height: Math.max(2, box.b - y).toFixed(1), class: cls }));
    }
    svgText(svg, x + barW / 2, y - 5, plain(count), 'lab-svg-val', 'middle');
  };
  settings.forEach((st, i) => {
    const cx = X(i + 0.5);
    const winsIfSame = i !== 3;
    drawBar(cx - barW - 2, st.same, winsIfSame ? 'lab-bar-win' : 'lab-bar-loss');
    drawBar(cx + 2, st.diff, winsIfSame ? 'lab-bar-loss' : 'lab-bar-win');
    svgText(svg, cx - barW / 2 - 2, box.b + 14, '=', 'lab-svg-axis', 'middle');
    svgText(svg, cx + barW / 2 + 2, box.b + 14, '≠', 'lab-svg-axis', 'middle');
    const correlation = has(st.same, st.diff) ? ratioOf(st.same - st.diff, st.total) : undefined;
    const e = `${grpW < 72 ? '' : 'E='}${fig(correlation, (v) => `${v >= 0 ? '+' : ''}${v.toFixed(3)}`)}`;
    const n = `n=${plain(st.total)}`;
    svgText(svg, cx, H - (narrow ? 40 : 24), narrow ? st.label : `${st.label} ${n}`, 'lab-svg-lbl', 'middle');
    if (narrow) svgText(svg, cx, H - 24, n, 'lab-svg-lbl', 'middle');
    svgText(svg, cx, H - 7, e, 'lab-svg-sub', 'middle');
  });
}

/** S on a line: what local hidden variables allow, what was measured, what quantum mechanics allows. */
function drawChshScale(svg, W, H, { s, lhv, tsirelson }) {
  if (!has(s, lhv, tsirelson)) return;
  const X = (v) => 14 + ((v - 1.5) / 1.5) * (W - 28);
  const y = H / 2;
  svg.append(
    svgEl('line', { x1: X(1.5), x2: X(3), y1: y, y2: y, class: 'lab-svg-tick' }),
    svgEl('line', { x1: X(1.5), x2: X(lhv), y1: y, y2: y, class: 'lab-svg-line lab-ln-muted' }),
    svgEl('line', { x1: X(lhv), x2: X(s), y1: y, y2: y, class: 'lab-svg-line lab-ln-live' })
  );
  for (const v of [lhv, tsirelson]) svg.appendChild(svgEl('line', { x1: X(v).toFixed(1), x2: X(v).toFixed(1), y1: y - 6, y2: y + 6, class: 'lab-svg-tick' }));
  plotDot(svg, X(s), y, 'lab-bar-win');
  svgText(svg, X(lhv), y + 20, `LHV ≤ ${lhv}`, 'lab-svg-axis', 'middle');
  svgText(svg, X(s), y - 11, `S = ${s}`, 'lab-svg-val', 'middle');
  svgText(svg, X(tsirelson), y + 20, `2√2 = ${tsirelson.toFixed(4)}`, 'lab-svg-axis', W < 420 ? 'end' : 'middle');
}

const SUPER = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const tenTo = (n) => `10${n < 0 ? '⁻' : ''}${[...String(Math.abs(n))].map((d) => SUPER[d]).join('')}`;

function drawLandauer(svg, W, H, tempK) {
  const { tempMinK, tempMaxK } = LANDAUER_DEFAULTS;
  const zj = (T) => computeLandauerHeat(1, T).perBitZj;
  const cmos = LANDAUER_SKY130_J_PER_BIT * 1e21;
  const { X, Y, box } = plotAxes(svg, W, H, {
    x: [0, tempMaxK], y: [-2, 6], xTicks: [0, 100, 200, 300, 400].map((v) => [v, String(v)]),
    yTicks: [-2, 0, 2, 4, 6].map((v) => [v, tenTo(v)]), xTitle: 'T / K', yTitle: 'E per bit / zJ',
  });
  const curve = [];
  for (let T = tempMinK; T <= tempMaxK; T += 4) curve.push([X(T), Y(Math.log10(zj(T)))]);
  plotLine(svg, curve, 'lab-ln-pure');
  plotLine(svg, [[X(0), Y(Math.log10(cmos))], [X(tempMaxK), Y(Math.log10(cmos))]], 'lab-ln-sorry');
  svgText(svg, box.l + 8, Y(Math.log10(cmos)) - 7, `SKY130 est. ${(cmos / 1000).toFixed(0)} aJ`, 'lab-svg-sorry');
  svgText(svg, box.r, Y(Math.log10(zj(tempMaxK))) - 8, 'k_B T ln 2', 'lab-svg-pure', 'end');
  const y = Y(Math.log10(zj(tempK)));
  svg.appendChild(svgEl('line', { x1: X(tempK).toFixed(1), x2: X(tempK).toFixed(1), y1: Y(Math.log10(cmos)).toFixed(1), y2: y.toFixed(1), class: 'lab-svg-guide' }));
  plotDot(svg, X(tempK), y, 'lab-bar-win');
  const flip = X(tempK) > (box.l + box.r) / 2;
  svgText(svg, X(tempK) + (flip ? -9 : 9), (y + Y(Math.log10(cmos))) / 2 + 4, `×${computeLandauerHeat(1, tempK).cmosRatio.toLocaleString('en-US')}`, 'lab-svg-val', flip ? 'end' : 'start');
}

/** Relative energy error of both integrators on H = (p² + q²)/2, started at q = 0, p = 1. */
export function oscillatorEnergyError(h, steps) {
  const verlet = [];
  const euler = [];
  let [q, p] = [0, 1];
  for (let k = 0; k <= steps; k++) {
    verlet.push(Math.abs(p * p + q * q - 1));
    euler.push((1 + h * h) ** k - 1);
    const half = p - (h / 2) * q;
    q += h * half;
    p = half - (h / 2) * q;
  }
  return { verlet, euler };
}

function drawShadow(svg, W, H, h) {
  const steps = 100;
  const { verlet, euler } = oscillatorEnergyError(h, steps);
  const bound = (h * h) / (4 - h * h);
  const [lo, hi] = [-6, 6];
  const { X, Y, box } = plotAxes(svg, W, H, {
    x: [0, steps], y: [lo, hi], xTicks: [0, 25, 50, 75, 100].map((v) => [v, String(v)]),
    yTicks: [-6, -3, 0, 3, 6].map((v) => [v, tenTo(v)]), xTitle: 'step k', yTitle: '|H_k − H₀| / H₀',
  });
  const at = (v) => Y(Math.min(hi, Math.max(lo, Math.log10(v || 1e-9))));
  const inside = euler.findIndex((v) => Math.log10(v) > hi);
  plotLine(svg, euler.slice(1, inside < 0 ? undefined : inside + 1).map((v, i) => [X(i + 1), at(v)]), 'lab-ln-ax');
  plotLine(svg, verlet.slice(1).map((v, i) => [X(i + 1), at(v)]), 'lab-ln-pure');
  svg.appendChild(svgEl('line', { x1: box.l, x2: box.r, y1: at(bound).toFixed(1), y2: at(bound).toFixed(1), class: 'lab-svg-guide' }));
  svgText(svg, box.r, 12, 'h²/(4−h²) bound ┄', 'lab-svg-axis', 'end');
  svgText(svg, box.r - 4, H - 48, 'Verlet', 'lab-svg-pure', 'end');
  svgText(svg, box.l + 8, H - 48, 'explicit Euler (1+h²)ᵏ − 1', 'lab-svg-ax');
}

function drawClustering(svg, W, H, xi) {
  const range = 40;
  const { X, Y, box } = plotAxes(svg, W, H, {
    x: [0, range], y: [0, 1], xTicks: [0, 10, 20, 30, 40].map((v) => [v, String(v)]),
    yTicks: [[0, '0'], [0.5, '0.5'], [1, '1']], xTitle: 'distance r / sites', yTitle: 'e^(−r/ξ)',
  });
  const curve = [];
  for (let r = 0; r <= range; r += 0.25) curve.push([X(r), Y(Math.exp(-r / xi))]);
  plotLine(svg, curve, 'lab-ln-live');
  if (xi > range) return;
  svg.appendChild(svgEl('line', { x1: X(xi).toFixed(1), x2: X(xi).toFixed(1), y1: Y(Math.exp(-1)).toFixed(1), y2: box.b, class: 'lab-svg-guide' }));
  plotDot(svg, X(xi), Y(Math.exp(-1)), 'lab-bar-win');
  const flip = xi > range / 2;
  svgText(svg, X(xi) + (flip ? -9 : 9), Y(Math.exp(-1)) + (flip ? 18 : -5), `ξ = ${xi.toFixed(2)}`, 'lab-svg-val', flip ? 'end' : 'start');
}

/** How many of the four cycles each run takes: the busy cycles, then the cycle that delivers the product. */
function drawMulCycles(svg, W, H, runs) {
  const left = 96;
  const cell = (W - left - 14) / 4;
  const rowH = (H - 40) / runs.length;
  runs.forEach(([name, cycles, cls], i) => {
    const y = 6 + i * rowH;
    svgText(svg, 0, y + rowH / 2 + 2, name, cls === 'lab-bar-leak' ? 'lab-svg-ax' : 'lab-svg-lbl');
    for (let c = 0; c < cycles; c++) {
      const done = c === cycles - 1;
      svg.appendChild(svgEl('rect', { x: (left + c * cell + 1).toFixed(1), y: y.toFixed(1), width: (cell - 2).toFixed(1), height: (rowH - 8).toFixed(1), class: done ? cls : 'lab-bar-loss' }));
      svgText(svg, left + (c + 0.5) * cell, y + rowH / 2 + 1, done ? 'done' : 'stall', done ? 'lab-svg-on' : 'lab-svg-val', 'middle');
    }
  });
  for (let c = 0; c < 4; c++) svgText(svg, left + (c + 0.5) * cell, H - 20, String(c), 'lab-svg-axis', 'middle');
  svgText(svg, W - 14, H - 4, 'clock cycle', 'lab-svg-axis', 'end');
}

/**
 * Pages about one result each. Every row needs `lab_<key>.js`, which exports `mountLabPanel`, an icon `lab-<key>` and, unless it says `core: false`, a core `lab_<key>.wasm`.
 * `front` puts the tab before the numbered ones, `json` is the file behind the page.
 * `tip` is the rollover of the tab, the badge and the title: title, tag, technical text, plain text. It is here because tips.wasm is full.
 */
const RESULT_PAGES = Object.freeze([
  { key: 'chain', core: false, front: true, json: '/data/lab-chain.json', label: 'INFORMATION TO GRAVITY', badge: 'CHAIN · 14 LINKS', title: 'From Information to Einstein’s Equation, Link by Link',
    tip: ['Can gravity be derived from information?', 'MAP OF THE PROOFS',
      'Every link from operational axioms through quantum states, entropy, horizons and the Clausius relation to G + Λg = 8πG T, with its status: proved in the library, proved for a special case, compiled but not in the library yet, literature, assumed, conjecture or missing.',
      'The road from rules about information to gravity, with every step marked for what it is. Send a light along it and see where it stops. It is not a derivation of gravity from information.'] },
  { key: 'noise', label: '16 COUNTING NOISE · Λ(z)', badge: 'DATA TEST · ln B = −10.6', title: 'Dark Energy as Counting Noise, Against DESI DR2 and Pantheon+',
    tip: ['Is dark energy counting noise?', 'OWN DATA TEST',
      'Everpresent Λ, Model 1 of Ahmed et al. 2004, against DESI DR2 and Pantheon+ distances: ln B = −10.6 for noise with mean zero over a constant Λ. The plan was fixed before any data were loaded. Nobody outside the project has checked it, and no Lean proof covers it.',
      'Draw random universes in which dark energy is the leftover of a count of spacetime grains, and see how they miss the measured distances. This counts against one version of the idea, not against grainy spacetime.'] },
  { key: 'regime', label: '17 FINITE VS INFINITE · BCC', badge: 'EXPLORER · DIAGONAL', title: 'Finite Recurrence vs Infinite Shift & 3D BCC [1,1,1] Photon-Pair Delays',
    tip: ['Finite recurrence vs infinite shift & [1,1,1] diagonal delays', 'INTERACTIVE LAB',
      'Explore Dirichlet phase-torus recurrence vs the c₀₀(ℤ) bilateral shift, and compare Bisio-D’Ariano-Perinotti composite-photon pair (2 ω_Weyl(k/2)) vs our cos kx cos ky cos kz comparison formula along [1,1,1] (assuming grid scale = E_Pl; linear asymmetry vanishes on coordinate planes, ~73% of sky directions pass LHAASO). Browser f64 arithmetic; no Lean proof covers this Wasm core.',
      'Watch a finite quantum system always return while an infinite shift escapes forever, then compare two grid formulas along the cube diagonal against gamma-ray burst limits (~73% of sky directions pass, so this does not exclude a 3D grid).'] },
  { key: 'bits', core: false, label: '18 WHOLE BITS · S = N ln 2', badge: 'OLD IDEA, TESTED BY US, IN TROUBLE', title: 'Black Holes That Take In Whole Bits, Against GW250114',
    tip: ['Does a black hole store whole bits?', 'OLD IDEA, TESTED BY US, IN TROUBLE',
      'S = A/4 = N ln 2 (Bekenstein 1974, Mukhanov 1986) gives evenly spaced lines, which equal an echo of strength exp(−πΓ/Δ). For GW250114: 60% after 90 ms, against a limit of 5.9% from a preprint. The echo calculation is ours, nobody outside the project has checked it, and no Lean proof covers it.',
      'If a black hole can only hold a whole number of yes-or-no answers, it should throw part of a wave back, like an echo. One loud merger showed no such echo. That is trouble for the idea, but not the end: a newborn black hole may blur it.'] },
  { key: 'sixj', label: '19 SU(2) 6j · PENTAGON', badge: 'SU(2) RECOUPLING · PROVED IN LEAN', title: 'Wigner 6j Symbols and the Biedenharn–Elliott Identity',
    tip: ['6j symbols and the pentagon identity', 'PROVED IN LEAN',
      'Exact SU(2) Wigner 6j symbols on a tetrahedron, the Biedenharn–Elliott identity term by term, and the orthogonal recoupling matrix. Not covered: Ponzano–Regge asymptotics, Regge symmetries, back-coupling.',
      'Six spins on a tetrahedron give one number. See which changes leave it alone.'] },
  { key: 'foam', label: '20 SPIN FOAM BOUNDARIES', badge: 'BOUNDARY & GLUING · PROVED IN LEAN', title: 'Boundary Spin Networks and Gluing of Finite Spin Foams',
    tip: ['Spin foam boundaries and gluing', 'PROVED IN LEAN',
      'Boundary spin networks, gauge invariance and gluing of labelled spin foams, on the SU(2) theta network with spins 1/2, 1/2, 1. Not covered: embedded complexes, equivalence of foams, amplitudes derived from the labels.',
      'Turn a small spin foam, glue two together, and see which numbers stay the same.'] },
  { key: 'sprinkle', label: '21 CAUSAL SET SPRINKLINGS', badge: 'FLAT 1+1D MEAN · PROVED IN LEAN', title: 'Mean Benincasa–Dowker Action of Sprinkled Causal Diamonds',
    tip: ['Random points in flat spacetime', 'MEAN PROVED IN LEAN',
      'Poisson sprinklings of a flat 1+1D causal diamond, their interval counts, and the mean Benincasa–Dowker action E[S] = 1 − exp(−ρV). Not covered: variance, single sprinklings, curvature, higher dimensions.',
      'Scatter random points in a piece of spacetime and see what their average action is.'] },
  { key: 'posets', label: '22 COUNTING PARTIAL ORDERS', badge: 'LEADING ORDER · PROVED IN LEAN', title: 'Labelled Partial Orders: log₂ Pₙ = n²/4 + o(n²)',
    tip: ['How many partial orders are there?', 'LEADING ORDER PROVED IN LEAN',
      'Labelled partial orders on Fin n, their code by linear extension and cover graph, the two-layer family, and log₂ Pₙ = n²/4 + o(n²). Not covered: the 3n/2 term and the three-layer theorem.',
      'Draw an order, see how it is encoded, and see how fast the number of possible orders grows.'] },
  { key: 'antiparticles', label: '23 WHY ANTIPARTICLES', badge: 'ONLY WITH TWO CONDITIONS · PROVED IN LEAN', title: 'Opposite Charge from the Speed Limit, a Lowest Energy and a Charge That Can Be Sent',
    tip: ['Do antiparticles exist because of the speed limit?', 'PROVED IN LEAN, BOTH WAYS',
      'As a general law disproved by two explicit worlds with SpeedLimit and without the opposite charge. Proved: if no signal beats light, the energy has a lowest value and a conserved charge can be delivered, a state of the opposite charge exists. Not covered: that nature obeys the conditions, neutral particles, equal mass in general.',
      'One device sends a charge, a distant one waits for it. Take the antiparticles away and see what the receiver reads before light could arrive.'] },
  { key: 'influence', label: '24 ORDER FROM CONSISTENCY', badge: 'WITH TWO CONDITIONS · PROVED IN LEAN', title: 'Networks of Events: One Outcome for Every Reaction, and When That Forbids Loops',
    tip: ['Can an order of events come from consistency?', 'PROVED IN LEAN, WITH TWO CONDITIONS',
      'Who can influence whom is given. If all influences can be active in one situation and every event reads finitely many others, exactly one outcome for every choice of reactions ⇔ no loops of influence and a finite past for every event. Consistency alone is not enough: three events can influence each other in a circle and stay consistent.',
      'Wire up a few events that send each other bits. See when every way of reacting gives exactly one history, and when that rules out circles.'] },
  { key: 'order', label: '25 BEAT THE ORDER', badge: 'E0 · 3-PLAYER GAME · 5/8 · 3/4 · 1', title: 'Beat the Order: A Game No Turn Order Always Wins',
    tip: ['Can three players beat every turn order without a contradiction?', 'E0 · CLASSICAL 3-PLAYER GAME',
      'Three players in a circle each guess ¬x_{j+1} ∧ x_{j+2}. On fair bits, a fixed turn order wins at most 5/8 and an adaptive one at most 3/4, also with shared dice; circleRule is consistent and wins 8/8. With two players, a consistent deterministic rule leaves a fixed order. Pure math (E0): nobody knows a device that does this.',
      'Three players must say something about each other’s bits. In turns they win 5 or 6 of 8 rounds at best. With a loop in which nobody is first, they win all of them. Nobody knows a device that does this.'] },
  { key: 'law', label: '26 WORK AND FREE ENERGY', badge: 'E0 · ISOLATED UNITARY QUANTUM', title: 'How Often Does a Push Beat the Free-Energy Cost?',
    tip: ['How often does a push beat the free-energy cost?', 'PROVED IN LEAN (E0)',
      'Finite-dimensional isolated unitary quantum systems starting in a thermal state with two-point energy measurements: exponential work average equals exp(−βΔF), average work stays at or above ΔF, and the fraction of runs at or below ΔF − x stays under exp(−βx). Excludes measurement feedback and black-hole horizons.',
      'Push a warm quantum system and measure its energy before and after. A single try can cost less work than the free-energy change. On average none of it is saved, and big savings are exponentially rare. That changes if something outside resets the system.'] },
  { key: 'which', label: '27 WHICH SPACETIME', badge: 'E0 + SIMULATED · SINGLE CAUSAL ORDER', title: 'Which Spacetime Is This? Telling Curved from Flat Using Only Causal Order',
    tip: ['Can one random causal order tell which spacetime it came from?', 'PROVED IN LEAN (E0) + COMPUTED OFF-KERNEL',
      'Lean proves that for any non-empty finite list (m > 0) of continuous strictly positive (Ω > 0), finite-volume, pairwise non-isometric conformally flat 4D spacetimes at a known density ρ → ∞, a family-dependent rule identifies the spacetime with error → 0. Separate off-kernel GPU simulations find ~40,960 dots for 95% held-out accuracy at H τ = 0.50 (computed, not proved). Hauptvermutung remains open.',
      'Scatter dots into a flat or gently curved 4D double cone, erase all coordinates, and try to guess which world the web of cause and effect came from, beside the computer’s held-out accuracy curve.'] },
  { key: 'tent', label: '28 WHAT COMES BACK OUT', badge: 'E0 · HAAR BIPARTITE STATES', title: 'What Comes Back Out: Random-State Purity and Entropy Tent',
    tip: ['What comes back out of a random pure quantum state?', 'PROVED IN LEAN (E0)',
      'Assuming a unitary-invariant probability measure on finite-dimensional bipartite pure states: exact mean purity (m + n)/(mn + 1), mean von Neumann entropy (in nats) in [min(ln m, ln n) − ln 2, min(ln m, ln n)], and purity-deficit lower bound ln m − ln(1 + (m² − 1)/(mn + 1)). Excludes gravity, black-hole dynamics, single-draw concentration, and the exact Page (1993) formula (computed in Wasm).',
      'Split a pure quantum state picked evenly at random and move one quantum bit outside at a time. On average, the outside piece looks almost like noise early on; past halfway, its entropy has to fall back down like a tent. Nothing here is about gravity or black holes.'] },
  { key: 'doors', label: '29 WHAT COULD DIFFER · DOORS', badge: '7 DOORS · 0 OF 25 PASS · 1-NAT CLIFF', title: 'What Could Still Be Different About Gravity',
    tip: ['What could still be different about gravity?', 'PROVED LIMITS + OFF-KERNEL AUDIT',
      'Maps the seven mathematical doors beyond pointwise local-horizon curvature (where algebraic curvature only rescales G), audits 25 extra-assumption proposals against five rules of our own choice (13 have a row in the table and 12 were dropped in one line; 0 pass all five; open doors stay marked OPEN), and compares two horizons with the exact same microstate count across the proved 1-nat fluctuation threshold.',
      'Open the seven doors where gravity could still differ from general relativity, read each in plain words or open For experts, and slide a horizon from quiet to trembling at the exact same microstate count.'] },
  { key: 'cliff', label: '30 SIX-BODY CLIFF', badge: 'OPENAI + OWN THEOREMS · E0', title: 'Six Bodies, Infinity and a Number No Computer Can Find',
    tip: ['What goes wrong with gravity at six bodies?', 'PROVED IN LEAN (E0) + SIMULATED IN WASM',
      'Restates OpenAI’s Dec 31 Newtonian N-body theorems (PP-0551 to PP-0555), with our own: halting probabilities of universal machines are not computable (PP-0576), Plummer softening at any r_min > 0 gives every start a unique motion for all time (PP-0577), and as r_min goes to zero the chance to last stays 1, which for equal masses with Gaussian starts is Newton’s value exactly for n <= 5 (PP-0578). Newton’s pull is put in, not derived. Orbits are calculated in your browser; two pictures are drawn with invented values.',
      'Six point masses can fly to infinity in finite time, and how likely they are not to is a number that no computer can find. Soften the pull a little and both problems are gone.'] },
  { key: 'ring', core: false, label: '31 BLACK HOLE MERGERS · AREA & ECHO', badge: 'LIVE · UNFINISHED', title: 'Black hole mergers: did they grow, and did any echo?',
    tip: ['Black hole mergers: did they grow, and did any echo?', 'LIVE UNFINISHED RUNS · NO LEAN PROOF',
      'Live watcher for 27 loud public GWOSC mergers (SNR >= 20, both masses >= 5 solar masses): disjoint before/after horizon area growth g, planted-signal mistake checks, and 1-bit horizon echo searches. Computed off-kernel; no Lean proof covers it.',
      'Watch 27 black hole mergers open one by one from quietest to loudest, alongside planted signals that test whether our program catches mistakes and a search for echoes. Numbers from a running job are unfinished.'] },
  { key: 'break', label: '32 WHERE THE AREA RULE BREAKS', badge: 'COMPUTED · LATTICE ENTROPY', title: 'Where the Area Rule Breaks',
    tip: ['Where does the area rule break on a lattice?', 'COMPUTED · NO LEAN PROOF FOR CURVES',
      'Compares four flat lattice controls against eight climbing lattice families, frustrated gapped range-3 springs, and 3D thick-slab sharing decay across finer grid spacings. The curves and checks are computed off-kernel (recomputed with 50 digits) and in Wasm; no Lean proof covers them (five related Lean theorems are linked separately on the page). A lattice is not spacetime.',
      'Pick a lattice system, grow the box with a slider, and watch entropy per wall cell flatten out or climb, beside which assumption of the surface-factor theorem that system fails.'] },
  { key: 'real', label: '33 REAL SPACETIME OR FAKE?', badge: 'COMPUTED · CAUSAL ORDERS', title: 'Real Spacetime or Fake?',
    tip: ['Can you tell a real spacetime from a fake using causal order alone?', 'COMPUTED · NO LEAN PROOF FOR MODELS',
      'Six side-by-side causal-order riddles from a single blind exam (3,100 unseen recognition orders, 1,000 4D curvature twins, 3,600 unseen-shape dimension orders, and 46,080 adversarial fake checks across 3 non-disconnected families), live 64-dot four-event pattern counting and 2D four-event curvature quadrature in Wasm, and links to four separate landed Lean theorems. No Lean proof covers the neural networks or blind-exam scores.',
      'Pick which web of dots and arrows came from a real spacetime, see how simple counting and trained neural networks got fooled by unseen fakes, and bend a 2D diamond to watch an exact four-event Lean test climb from zero.'] },
]);

export async function mountLabCockpit(rootEl, hooks = {}) {
  ensureLabCss();
  const { onVerifyProof, onOpenSource, onOpenInIndex, onOpenInGraph, onOpenLive, onSwitchView, getProofMap, initialTab, onTabChange } = hooks;
  rootEl.textContent = '';

  const loadingBanner = domEl('div', 'lab-loading', 'LOADING /lab.json · ZERO DO RPCS · ZERO 4TU BUNDLED…');
  rootEl.appendChild(loadingBanner);
  const listCode = Promise.all([import(`./lab_cards.js${new URL(import.meta.url).search}`), import(`./viz_kit.js${new URL(import.meta.url).search}`)]);
  listCode.catch(() => {}); // reported below, where it is awaited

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

  // The open lab: toolbar and panels. The list of all labs stands before it.
  const labMain = domEl('div', 'lab-main');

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

  const V2_LENS_ALIASES = Object.freeze({
    v2: 'campaigns',
    campaigns: 'campaigns',
    bridges: 'bridges',
    omnibus: 'omnibus',
    microlabs: 'micro_labs',
    micro_labs: 'micro_labs',
    telemetry: 'telemetry',
  });
  const setPageTip = (node, page) => {
    const [title, tag, ...texts] = page?.tip ?? [];
    if (title) Object.assign(node.dataset, { tipTitle: title, tipTag: tag, tip: texts.join('\x1e') });
    else for (const name of ['tip', 'tipTitle', 'tipTag']) delete node.dataset[name];
  };
  const labPanels = new Map();
  let activeLabKey = 'list';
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
  let coneLabController = null;
  let coneLabLoading = false;
  const conePanel = domEl('div', 'lab-cone-panel');
  conePanel.id = 'lab-cone-panel';
  conePanel.hidden = true;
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
    coneLabController?.setPaused?.(labViewPaused || activeLabKey !== 'cone');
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

  async function ensureConeLabMounted() {
    if (coneLabController || coneLabLoading) return;
    coneLabLoading = true;
    try {
      const { mountConeLabPanel } = await import(`./lab_cone.js${new URL(import.meta.url).search}`);
      coneLabController = await mountConeLabPanel(conePanel, { onOpenSource });
      syncChildLabPause();
    } catch (err) {
      conePanel.textContent = `LIGHT CONE LAB ERR: ${err.message || err}`;
    } finally {
      coneLabLoading = false;
    }
  }

  async function ensureResultPageMounted(page) {
    if (page.controller || page.loading) return;
    page.loading = true;
    try {
      const { mountLabPanel } = await import(`./lab_${page.key}.js${new URL(import.meta.url).search}`);
      page.controller = await mountLabPanel(page.panel, { onOpenSource, onVerifyProof });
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
              if (view === 'lab') setActiveLab(sub, true);
              else onSwitchView?.(view, sub);
            },
            onShow: (exhibit) => { if (activeLabKey === 'exhibits') tbBadge.textContent = exhibit.scope_badge; },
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
                const slug = lensId === 'campaigns' ? 'v2' : lensId;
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

  // Badge, title, rollover and data file of each tab.
  const TAB_HEAD = {
    bell: ['E4 RAW-DATA LAB', manifest.title || 'Loophole-Free Bell Test', 'lab.bell.p_binom', '/lab.json'],
    landauer: ['THERMODYNAMICS · LANDAUER', 'Landauer Erasure Bound & SKY130 Switching Energy', 'lab.landauer.emin', '/lab.json'],
    crypto: ['ITS CRYPTO · VERIFIED', 'MAC61, Rényi Privacy Amplification & Constant-Time Multiplier', 'lab.crypto.tag', '/lab.json'],
    spectral: ['SPECTRAL · LIEB-ROBINSON', 'Symplectic Verlet Shadow Bound & Hastings Exponential Clustering', 'lab.spectral.shadow', '/lab.json'],
    pi: ['THE π LAB · 3-RUNG', 'Equidistribution, Irrationality & the Borel Normality Barrier', 'lab.pi.charter', '/lab-pi.json'],
    quest: ['EMPIRICAL QUEST · 4-WAVE', 'Four-Wave Split-Kernel Expedition (C1–C5 · B1–B4 · room=lab)', 'lab.quest.charter', '/lab-quest.json'],
    zeta: ['ZETA & CHAOS · CC0-1.0', 'Fermion Slater DPP, SLOCC Filter & Seven Approaches to RH', 'lab.zeta.charter', '/lab-zeta.json'],
    silicon: ['SILICON · CIC₀ (axioms = ∅)', 'SKY130 CMOS Switching, DFF Timing & Axiom Census', 'lab.silicon.cic0_tier', '/lab-silicon.json'],
    sweep: ['GPU SWEEP · FINISHED RUN', 'Kerr Horizon, FP64 Cosmology & CERN CMS Dimuon Sweep (U1 + U2)', 'lab.sweep.epistemic', '/lab-sweep.json'],
    gap: ['UNDECIDABILITY · PP-0253', 'Undecidability of the Spectral Gap', 'lab.gap.scope', ''],
    magic: ['QUANTUM MAGIC · CIC₀ FARKAS', 'Quantum Contextuality, Stabilizer Polytopes & Pure-CIC₀ Farkas Magic Witnesses', 'lab.magic.scope', '/lab-magic.json'],
    ym: ['YANG-MILLS & GRIBOV · PP-0254–0256', 'Constructive Yang-Mills Area Law, FMS Higgs & 3D Singer-Gribov Horizon', 'lab.ym.scope', '/lab-ym.json'],
    core: ['RV64IM CIRCUIT · CORE64_CORRECT', 'Gate-Level RV64IM Core: core64_correct', 'lab.core.scope', '/core64.json'],
    cone: ['CAUSAL ORDER · ISCAUSALISO_IFF', 'Causal Order Fixes Minkowski Space', 'lab.cone.scope', ''],
    ...Object.fromEntries(RESULT_PAGES.map(({ key, badge, title, json = '' }) => [key, [badge, title, `lab.${key}.scope`, json]])),
    v2: ['EMPIRICAL LAB v2 · 5-LENS', 'Campaigns E4/E3.5, 4 Measure Bridges & Omnibus Validation Ledger', 'lab.v2.architecture', '/lab-v2.json'],
  };
  const V2_FILES = { omnibus: '/lab-omnibus.json', campaigns: '/lab-campaigns.json', telemetry: '/lab-quest.json' };

  function syncToolbarForTab(key) {
    const exhibit = key === 'exhibits' && `exh.${activeExhibitSlug}`;
    const [badge, title, tipKey, file] = exhibit ? ['EXHIBIT', labCards.titleOf(`exhibits/${activeExhibitSlug}`), exhibit, '/exhibits.json'] : TAB_HEAD[key];
    toolbar.dataset.lab = key;
    tbBadge.textContent = badge;
    tbBadge.dataset.tipKey = tipKey;
    tbTitle.textContent = title;
    tbTitle.dataset.tipKey = exhibit || `lab.title.${key}`;
    for (const node of [tbBadge, tbTitle]) setPageTip(node, resultPages.get(key));
    for (const el of [causalPill, btnSource, btnIndex, btnGraph]) el.hidden = key !== 'bell';
    jsonLink.hidden = !file;
    const href = (key === 'v2' && V2_FILES[activeV2Lens]) || file || '/lab.json';
    jsonLink.href = href;
    jsonLink.textContent = `${href.slice(1).toUpperCase()} ↗`;
    jsonLink.dataset.tipLive = `Active manifest shard: ${jsonLink.href}`;
  }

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
    if (key === 'cone') ensureConeLabMounted();
    if (resultPages.has(key)) ensureResultPageMounted(resultPages.get(key));
    if (key === 'v2') ensureV2LabMounted(activeV2Lens);
  }

  /** Opens a lab beside the list, or the list alone for `all`, `exhibits` and unknown names. `list` is the address `#lab`: the first lab, or the list where both don't fit. */
  function setActiveLab(key, notify = true) {
    const first = !key || key === 'list' ? labCards.start() : '';
    const rawKey = first || String(key || 'list');
    const slug = rawKey.startsWith('exhibits/') ? labCards.resolve(rawKey.toLowerCase()).slice(9) : '';
    const lens = Object.hasOwn(V2_LENS_ALIASES, rawKey) ? V2_LENS_ALIASES[rawKey] : null;
    const target = slug ? 'exhibits' : lens ? 'v2' : labCards.resolve(rawKey) || (rawKey === 'list' ? 'list' : 'all');
    activeLabKey = target;
    activeExhibitSlug = slug;
    if (lens) activeV2Lens = lens;
    for (const [k, panel] of labPanels.entries()) panel.hidden = k !== target;
    labCards.show(slug ? `exhibits/${slug}` : target);
    if (labPanels.has(target)) {
      syncToolbarForTab(target);
      labMain.scrollTop = 0;
      mountTab(target);
    }
    syncChildLabPause();
    if (notify || first) onTabChange?.(slug ? `exhibits/${slug}` : lens ? rawKey : target);
  }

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
    domEl('span', 'lab-card-title', '1 · DUAL INFERENCE & KERNEL CHECK'),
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
  const btnVerify = domEl('button', 'btn btn-verify lab-verify-btn', 'VERIFY IN BROWSER');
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
      `MicroKernel.hensen2015_e4_certificate ← ${pMeta.url || '/proof-hensen2015_e4.ndjson.gz'} · nanoda_lib 0.4.33`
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
      fillKv(kv, rows);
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
    domEl('span', 'lab-card-title', '2 · arXiv:1508.05949 FIG. 4a'),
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
  const chartWrap = tip(liveChart('Hensen 2015 arXiv:1508.05949 Fig. 4a: 8 counts across 4 CHSH settings', 230, (svg, w, h) => drawFig4a(svg, w, h, fig4aSettings)).wrap, 'lab.bell.fig4a');
  const chshScale = tip(liveChart(chshText, 64, (svg, w, h) => drawChshScale(svg, w, h, { s: chshS, lhv: lhvBound, tsirelson: published.tsirelson_bound })).wrap, 'lab.bell.fig4a');

  // Interactive Sandbox Controls (Kill Switch K2)
  const sbBox = domEl('div', 'lab-sb-controls');
  sbBox.appendChild(
    tip(
      domEl('div', 'lab-sub-hdr', 'SETTING-CONDITIONAL BET · EDIT → PostHocSandboxInvalid'),
      'lab.bell.firewall_states'
    )
  );

  const slRow = domEl('div', 'lab-slider-row');

  const betText = (name, num) => `${name} = ${plain(num)}/${plain(canonDen)} (${fig(ratioOf(num, canonDen), fixed(4))})`;
  const winWrap = tip(domEl('label', 'lab-slider-lbl'), 'lab.bell.p_ville');
  const winValTxt = domEl('span', 'lab-slider-val', betText('w_win', canonWin));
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
  const lossValTxt = domEl('span', 'lab-slider-val', betText('w_loss', canonLoss));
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
  const btnAttack = domEl('button', 'btn btn-xs lab-btn-warn', 'MARGINAL-SKEW ATTACK');
  btnAttack.type = 'button';
  btnAttack.id = 'lab-marginal-attack-btn';

  const btnReset = domEl('button', 'btn btn-xs', 'RESET TO CANONICAL');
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
  p2.append(p2Hdr, watermark, chartWrap, chshScale, sbBox);

  // ---------------------------------------------------------------------------
  // PANEL 3: 100% In-RAM Client-Side data.zip / bell_open_data.txt Verifier
  // ---------------------------------------------------------------------------
  const p3 = domEl('section', 'lab-card lab-p3');
  p3.setAttribute('aria-label', 'Client-Side Raw Data Drop Verifier');
  const p3Hdr = tip(domEl('div', 'lab-card-hdr'), 'lab.bell.heralding');
  p3Hdr.append(
    domEl('span', 'lab-card-title', '3 · RAW-DATA CHECK IN RAM'),
    domEl('span', 'pill c-pure', '0 BYTES UPLOADED · ZERO 4TU ON R2')
  );

  const p3Guide = tip(domEl('div', 'lab-drop-guide'), 'lab.bell.heralding');
  const p3Steps = domEl('div', 'lab-p3-steps');
  const dlBtn = tip(domEl('a', 'btn btn-verify lab-dl-btn', '1 · data.zip FROM 4TU · 149 KB ↗'), 'lab.bell.heralding');
  dlBtn.dataset.tipLive = 'TU Delft 4TU.ResearchData · 149 KB · 0 bytes mirrored on R2/Git';
  dlBtn.href = manifest.provenance?.raw_archive_url || 'https://doi.org/10.4121/uuid:6e19e9b2-4a2d-40b5-8dd3-a660bf3c0a31';
  dlBtn.target = '_blank';
  dlBtn.rel = 'noopener';
  const guideTxt = domEl(
    'span',
    'lab-guide-txt',
    'CC0-1.0 vs 4TU Art. 4/9: raw rows not mirrored · SHA-256 + heralding filter → 8 Fig. 4a counts'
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
    domEl('div', 'lab-drop-title', '2 · DROP OR SELECT data.zip | bell_open_data.txt'),
    domEl('div', 'lab-drop-sub', `Expected data.zip SHA-256: ${provenance.expected_zip_sha256 ? `${provenance.expected_zip_sha256.slice(0, 24)}…` : MISSING} · Native DecompressionStream('deflate-raw')`)
  );

  const dropBtns = domEl('div', 'lab-drop-btns');
  const btnSelfTest = domEl('button', 'btn btn-xs', '6-ROW FILTER SELF-TEST');
  btnSelfTest.type = 'button';
  btnSelfTest.id = 'lab-selftest-btn';
  const btnClearDrop = tip(domEl('button', 'btn btn-xs', 'CLEAR RAM'), 'lab.bell.heralding');
  btnClearDrop.type = 'button';
  dropBtns.append(btnSelfTest, btnClearDrop);

  const dropOut = tip(domEl('div', 'lab-drop-out'), 'lab.bell.drop_out');
  dropOut.id = 'lab-drop-out';
  dropOut.appendChild(
    domEl('div', 'lab-verify-hint', 'NO FILE · 0 bytes uploaded · 16-cell table in volatile RAM')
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
      ['LINES NOT READABLE', res.malformedLines > 0 ? `${res.malformedLines.toLocaleString('en-US')} skipped` : '0', res.malformedLines > 0 ? 'c-sorry' : ''],
      ['IN-RAM ELAPSED', `${metaInfo.elapsedMs.toFixed(1)} ms · 0 bytes uploaded`, 'c-pure'],
    ];
    fillKv(sum, rows);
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
    fillKv(sum, rows);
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
      label: 'Synthetic 6-Row Fixture (expected: 2 valid, 1 rejected by each of the 4 rules)',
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
    domEl('span', 'lab-card-title', '4 · TCB & PROVENANCE'),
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
  fillKv(tcbGrid, tcbRows.map((row) => [...row, 'lab.bell.tcb']));

  const stageHdr = tip(domEl('div', 'lab-sub-hdr', '5-STAGE END-TO-END PROVENANCE & TRUST CHAIN'), 'lab.bell.provenance');
  const stages = [
    ['1. External Archive (TCB)', `4TU.ResearchData data.zip (SHA-256 ${provenance.expected_zip_sha256 ? `${provenance.expected_zip_sha256.slice(0, 8)}…` : MISSING}), DOI ${provenance.doi || MISSING} — never hosted on R2 or Git.`],
    ['2. Client-RAM Filter (TCB)', `Browser-side integer heralding filter (heraldingFilterKernelChecked = ${yesNo(tcb.heralding_filter_kernel_checked)}): ${fig(provenance.candidate_rows_expected)} rows -> ${fig(provenance.trial_count)} heralded trials.`],
    ['3. Published Aggregates', provenance.published_count_summary || MISSING],
    ['4. Init-Only MicroKernel', `${pDecls} cone declarations, ${pAxDesc}, no Mathlib, no native_decide: exact binomial tail p ≤ ${pBinom} + setting-conditional Ville p ≤ ${pVilleBound}.`],
    ['5. Wasm + Mathlib Bridge', 'In-browser nanoda_lib 0.4.33 typecheck + CI Mathlib BellBridge -> chsh_pointwise (PP-0035, grade := special_case).'],
  ];
  const stageList = domEl('ol', 'lab-stage-list');
  for (const [sTitle, sDesc] of stages) {
    const li = tip(domEl('li', 'lab-stage-item'), 'lab.bell.provenance');
    li.append(domEl('span', 'lab-stage-k', sTitle), domEl('span', 'lab-stage-v', sDesc));
    stageList.appendChild(li);
  }

  const firewallNote = tip(domEl('div', 'lab-kv-grid'), 'lab.bell.firewall_states');
  fillKv(firewallNote, [
    ['RetrospectiveCanonical', 'fixed protocol replay, Hensen 2015', 'c-live'],
    ['PostHocSandboxInvalid', 'any parameter edit, watermark locked', 'c-ax'],
    ['ProspectivePreCommitted', 'reserved: hash-committed future runs', ''],
  ]);
  const firewallHdr = tip(domEl('div', 'lab-sub-hdr', 'CAUSAL FIREWALL · 3 STATES'), 'lab.bell.firewall_states');

  p4.append(p4Hdr, tcbGrid, stageHdr, stageList, firewallHdr, firewallNote);

  grid.append(p1, p2, p3, p4);
  labPanels.set('bell', grid);

  // === LAB 2: Landauer Bit-Erasure Calorimeter (PP-0027 · Dual B3+E3) ===
  const landPanel = domEl('div', 'lab-extra-grid');
  landPanel.hidden = true;
  {
    const c1 = domEl('section', 'lab-card');
    const h1 = tip(domEl('div', 'lab-card-hdr'), 'lab.landauer.emin');
    h1.append(domEl('span', 'lab-card-title', 'LANDAUER BOUND · E_min = N · k_B T ln 2'), domEl('span', 'pill c-pure', 'PP-0027 · DUAL B3+E3'));
    const slRow = domEl('div', 'lab-slider-row');
    const tWrap = tip(domEl('label', 'lab-slider-lbl'), 'lab.landauer.temp');
    const tVal = domEl('span', 'lab-slider-val', '');
    const tSl = document.createElement('input');
    tSl.type = 'range'; tSl.min = '4'; tSl.max = '400'; tSl.step = '1'; tSl.value = '300';
    tWrap.append(tVal, tSl);
    const nWrap = tip(domEl('label', 'lab-slider-lbl'), 'lab.landauer.bits');
    const nVal = domEl('span', 'lab-slider-val', '');
    const nSl = document.createElement('input');
    nSl.type = 'range'; nSl.min = '0'; nSl.max = '6'; nSl.step = '0.1'; nSl.value = '3';
    nWrap.append(nVal, nSl);
    slRow.append(tWrap, nWrap);
    const kv = domEl('div', 'lab-kv-grid');
    const chart = liveChart('Landauer bound and SKY130 estimate per erased bit against temperature', 280, (svg, w, h) => drawLandauer(svg, w, h, Number(tSl.value)));
    tip(chart.wrap, 'lab.landauer.cmos');
    const updateLand = () => {
      chart.redraw();
      const T = Number(tSl.value);
      const N = Math.round(Math.pow(10, Number(nSl.value)));
      tVal.textContent = `T = ${T} K${T <= 10 ? ' (cryo LHe)' : T === 300 ? ' (room temp)' : ''}`;
      nVal.textContent = `N = ${N.toLocaleString('en-US')} bits erased`;
      const calc = computeLandauerHeat(N, T);
      fillKv(kv, [
        ['PER-BIT BOUND (k_B T ln 2)', `${calc.perBitZj.toFixed(4)} zJ/bit`, 'c-live', 'lab.landauer.emin'],
        ['TOTAL MINIMUM HEAT (N bits)', `${calc.totalAj.toFixed(3)} aJ (${calc.totalEv.toFixed(2)} eV)`, 'c-pure', 'lab.landauer.emin'],
        ['SKY130 CMOS EST. (~50 aJ/bit)', `${calc.cmosFj.toFixed(2)} fJ (${calc.cmosRatio.toLocaleString()}× Landauer)`, 'c-sorry', 'lab.landauer.cmos'],
        ['JUN 2014 LAB', LANDAUER_DEFAULTS.labMeasurement, 'c-pure', 'lab.landauer.emin'],
      ]);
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
    c1.append(h1, chart.wrap, slRow, kv, acts);
    landPanel.appendChild(c1);
  }
  labPanels.set('landauer', landPanel);

  // === LAB 3: Information-Theoretic Security & F_{2^61-1} MAC61 Lab (PP-0136) ===
  const cryptoPanel = domEl('div', 'lab-extra-grid');
  cryptoPanel.hidden = true;
  {
    const c1 = domEl('section', 'lab-card');
    const h1 = tip(domEl('div', 'lab-card-hdr'), 'lab.crypto.tag');
    h1.append(domEl('span', 'lab-card-title', 'WEGMAN–CARTER MAC61 OVER MERSENNE PRIME F_{2^61−1}'), domEl('span', 'pill c-pure', 'PP-0136 · P=NP-INVARIANT'));
    const intro = tip(domEl('div', 'fx-t', 't = (k₁ · m + k₂) mod p,  p = 2⁶¹ − 1 = 2,305,843,009,213,693,951,  ε ≤ 1/p'), 'lab.crypto.tag');
    const inputs = domEl('div', 'lab-slider-row');
    const mkNum = (lbl, val, tk) => {
      const w = tip(domEl('label', 'lab-slider-lbl'), tk);
      w.appendChild(domEl('span', 'lab-slider-val', lbl));
      const inp = document.createElement('input');
      inp.type = 'text'; inp.className = 'lab-in'; inp.value = String(val);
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
      fillKv(kv, [
        ['COMPUTED TAG (k₁·m + k₂ mod p)', tag === undefined ? MISSING : `${tag} (0x${tag.toString(16)})`, 'c-pure', 'lab.crypto.tag'],
        ['EXACT FORGERY BOUND ε', '≤ 1 / (2⁶¹ − 1) ≈ 4.3368 × 10⁻¹⁹ (unconditional)', 'c-live', 'lab.crypto.tag'],
        ['BRANCHLESS RTL FOLD', 'Single-cycle Mersenne fold (hi + lo) proved in pp_mac61_unit', 'c-pure', 'lab.crypto.rtl'],
        ['SHANNON / rANS BOUND', 'SourceCoding.lean (B3) · zero computational axioms', '', 'lab.crypto.rtl'],
      ]);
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
      domEl('span', 'lab-card-title', 'RÉNYI-α PA (h15 DISCHARGED) · ML-KEM-768 · PP_CT_MUL_CTRL'),
      domEl('span', 'pill c-live', 'PP-0233 · PP-0039')
    );
    const intro2 = tip(domEl('div', 'fx-t', 'log₂ ε ≤ 1 − n·((f − R)/V)²/2,  α* = 1 + 2(f − R)/V²'), 'lab.crypto.tag');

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
      fillKv(a2Kv, [
        ['OPTIMAL RÉNYI α* = 1 + 2(f−R)/V²', fig(alpha, (a) => `${a.toFixed(4)} (${regime})`), alpha <= 2 ? 'c-pure' : 'c-ax', 'lab.crypto.tag'],
        ['DUPUIS i.i.d. ERROR BOUND (h15 DISCHARGED)', fig(log2Bound, (x) => `≤ 2^(${x.toFixed(2)}) ≈ ${inTens(x)}`), 'c-live', 'lab.crypto.tag'],
        ['CONDITIONED EVENT PENALTY −(α/(α−1))log₂(1/q)', fig(penalty, (bits) => `−${bits.toFixed(3)} bits (exact substate chain rule)`), 'c-pure', 'lab.crypto.tag'],
        ['ML-KEM-768 + MAC61 SPEC PARITY', 'Q=3329 · QINV=3327 · BARRETT_V=20159 · P61=2⁶¹−1', 'c-pure', 'lab.crypto.rtl'],
      ]);
    };
    for (const f of [fN, fF, fV, fR, fQ]) f.inp.addEventListener('input', updateRenyi);
    updateRenyi();

    const battleBar = domEl('div', 'lab-verify-bar');
    const battleTitle = domEl('span', 'lab-sub-hdr', 'PP_CT_MUL_CTRL · 4-CYCLE RTL vs TIMING MUTANTS');
    const battleSel = document.createElement('select');
    battleSel.className = 'sel';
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
        cyclesA: 1,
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
        cyclesA: 1,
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
        cyclesA: 2,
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
    const scenario = () => MUTANT_SCENARIOS.find((x) => x.id === battleSel.value) || MUTANT_SCENARIOS[0];
    const battleChart = liveChart('Clock cycles of the clean multiplier and of the mutant for two secrets', 136, (svg, w, h) =>
      drawMulCycles(svg, w, h, [['clean A, B', 4, 'lab-bar-pure'], ['mutant A', scenario().cyclesA, 'lab-bar-leak'], ['mutant B', 4, 'lab-bar-win']]));
    tip(battleChart.wrap, 'lab.crypto.rtl');
    const updateBattle = () => {
      const sc = scenario();
      battleChart.redraw();
      fillKv(battleKv, [
        ['CLEAN PP_CT_MUL_CTRL (BOTH SECRETS)', sc.cleanTrace, 'c-pure', 'lab.crypto.rtl'],
        [`MUTANT TRACE A (${sc.secretA})`, sc.mutantTraceA, 'c-ax', 'lab.crypto.rtl'],
        [`MUTANT TRACE B (${sc.secretB})`, sc.mutantTraceB, 'c-live', 'lab.crypto.rtl'],
        ['KERNEL REFUTATION WITNESS', `${sc.theorem} (diverges @ cyc=${sc.leakCycle})`, 'c-pure', 'lab.crypto.rtl'],
      ]);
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
    c2.append(h2, intro2, a2Inputs, a2Kv, battleBar, battleChart.wrap, battleKv, acts2);
    cryptoPanel.appendChild(c2);
  }
  labPanels.set('crypto', cryptoPanel);

  // === LAB 4: Symplectic Shadow Hamiltonian & Spectral Gap Lab (PP-0032) ===
  const specPanel = domEl('div', 'lab-extra-grid');
  specPanel.hidden = true;
  {
    const c1 = domEl('section', 'lab-card');
    const h1 = tip(domEl('div', 'lab-card-hdr'), 'lab.spectral.shadow');
    h1.append(domEl('span', 'lab-card-title', 'SHADOW HAMILTONIAN H̃_HO · HASTINGS CLUSTERING ξ = v_LR/Δ'), domEl('span', 'pill c-live', 'PP-0032'));
    const slRow = domEl('div', 'lab-slider-row');
    const hWrap = tip(domEl('label', 'lab-slider-lbl'), 'lab.spectral.step');
    const hLbl = domEl('span', 'lab-slider-val', '');
    const hSl = document.createElement('input');
    hSl.type = 'range'; hSl.min = '0.05'; hSl.max = '1.95'; hSl.step = '0.05'; hSl.value = '0.35';
    hWrap.append(hLbl, hSl);
    const gWrap = tip(domEl('label', 'lab-slider-lbl'), 'lab.spectral.gap');
    const gLbl = domEl('span', 'lab-slider-val', '');
    const gSl = document.createElement('input');
    gSl.type = 'range'; gSl.min = '0.05'; gSl.max = '2.00'; gSl.step = '0.05'; gSl.value = '0.50';
    gWrap.append(gLbl, gSl);
    slRow.append(hWrap, gWrap);
    const kv = domEl('div', 'lab-kv-grid');
    const shadowChart = liveChart('Relative energy error of Störmer–Verlet and explicit Euler over 100 steps', 260, (svg, w, h) => drawShadow(svg, w, h, Number(hSl.value)));
    const clusterChart = liveChart('Decay of correlations with distance', 260, (svg, w, h) => drawClustering(svg, w, h, 2 / Number(gSl.value)));
    const charts = domEl('div', 'lab-dual-row');
    charts.append(tip(shadowChart.wrap, 'lab.spectral.shadow'), tip(clusterChart.wrap, 'lab.spectral.hastings'));
    const updateSpec = () => {
      shadowChart.redraw();
      clusterChart.redraw();
      const h = Number(hSl.value);
      const gap = Number(gSl.value);
      hLbl.textContent = `step h = ${h.toFixed(2)} (stability boundary h < 2.00)`;
      gLbl.textContent = `spectral gap Δ = ${gap.toFixed(2)} (ξ = 2/Δ)`;
      const hw2 = h * h;
      const denom = 1 - hw2 / 4;
      const shadowBound = denom > 0 ? (hw2 / (4 * denom)) : Infinity;
      const euler100 = Math.pow(1 + hw2, 100);
      const xi = 2 / gap;
      fillKv(kv, [
        ['VERLET SHADOW BOUND |H_k−H₀|/H₀', denom > 0 ? `≤ ${(shadowBound * 100).toFixed(2)}% FOR ALL k ∈ ℕ` : 'UNSTABLE (|hω| ≥ 2)', denom > 0 ? 'c-pure' : 'c-ax', 'lab.spectral.shadow'],
        ['EXPLICIT EULER @ k=100 STEPS', `${euler100 > 1e6 ? euler100.toExponential(2) : euler100.toFixed(1)}× H₀`, 'c-ax', 'lab.spectral.shadow'],
        ['CORRELATION LENGTH ξ (v_LR=2)', `${xi.toFixed(2)} lattice sites (decay ~ e^{-r/${xi.toFixed(2)}})`, 'c-live', 'lab.spectral.hastings'],
        ['KERNEL VERIFIED CLOSURES', 'verletHO_shadow_iterate_kernel & explicitEulerHO_energy_iterate_kernel', 'c-pure', 'lab.spectral.shadow'],
      ]);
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
    c1.append(h1, charts, slRow, kv, acts);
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
  labPanels.set('cone', conePanel);
  for (const { key, panel } of resultPages.values()) labPanels.set(key, panel);

  labMain.append(toolbar, exhibitsPanel, grid, landPanel, cryptoPanel, specPanel, piPanel, questPanel, zetaPanel, v2Panel, siliconPanel, sweepPanel, gapPanel, magicPanel, ymPanel, corePanel, conePanel, ...[...resultPages.values()].map(({ panel }) => panel));
  const [{ mountLabCards }, { createObsIcon }] = await listCode;
  const labCards = await mountLabCards(rootEl, labMain, { pages: RESULT_PAGES, setPageTip, createIcon: createObsIcon });
  rootEl.append(labMain);
  setActiveLab(initialTab, false);

  return {
    setLabTab(key) {
      setActiveLab(key, false);
    },
    getActiveLab() {
      return activeLabKey === 'exhibits' ? `exhibits/${activeExhibitSlug}` : activeLabKey;
    },
    setPaused(nextPaused) {
      labViewPaused = Boolean(nextPaused);
      labCards.setPaused(labViewPaused);
      if (!labViewPaused) mountTab(activeLabKey);
      syncChildLabPause();
    },
    destroy() {
      labCards.destroy();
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
