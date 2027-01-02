// PhysProof Live — Strictly Lazy Unified OLED Symbology & Real-Data Micro-Visualization Kit
// Zero frameworks · Zero innerHTML · Zero inline style= · Zero emojis · 0 Hz idle CSS · ?v= cache-busted.

const SVG_NS = 'http://www.w3.org/2000/svg';

let cssLoaded = false;
export function ensureVizKitCss() {
  if (cssLoaded || typeof document === 'undefined') return;
  cssLoaded = true;
  if (document.querySelector('link[data-viz-kit-css="1"]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `/viz_kit.css${new URL(import.meta.url).search}`;
  link.dataset.vizKitCss = '1';
  document.head.appendChild(link);
}

function el(tag, cls = '', text = null) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== null && text !== undefined) n.textContent = String(text);
  return n;
}

function svgEl(tag, attrs = {}) {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) n.setAttribute(k, String(v));
  }
  return n;
}

// Cohesive 14x14 precision-instrument geometric OLED icon grammar (1.35px stroke, zero emojis)
export const OBS_ICON_SPECS = Object.freeze({
  index: [
    ['rect', { x: 2, y: 2, width: 4, height: 4 }],
    ['rect', { x: 8, y: 2, width: 4, height: 4 }],
    ['rect', { x: 2, y: 8, width: 4, height: 4 }],
    ['rect', { x: 8, y: 8, width: 4, height: 4 }],
  ],
  graph: [
    ['circle', { cx: 7, cy: 2.7, r: 1.4 }],
    ['circle', { cx: 3, cy: 10.9, r: 1.4 }],
    ['circle', { cx: 11, cy: 10.9, r: 1.4 }],
    ['path', { d: 'M6.2 3.9L3.8 9.6M7.8 3.9l2.4 5.7M4.4 10.9h5.2' }],
  ],
  journal: [
    ['path', { d: 'M7 3.2C5.7 2.2 3.7 2.1 2.2 2.7v8.4c1.5-.6 3.5-.5 4.8.5 1.3-1 3.3-1.1 4.8-.5V2.7c-1.5-.6-3.5-.5-4.8.5zM7 3.2v8.4' }],
  ],
  os: [
    ['rect', { x: 2, y: 2.5, width: 10, height: 9 }],
    ['path', { d: 'M2 5.2h10M4.5 7.7l1.6 1.2-1.6 1.2M7.3 10.1h2.7' }],
  ],
  soc: [
    ['rect', { x: 3.7, y: 3.7, width: 6.6, height: 6.6 }],
    ['rect', { x: 5.7, y: 5.7, width: 2.6, height: 2.6 }],
    ['path', { d: 'M5.5 1.5v2.2M8.5 1.5v2.2M5.5 10.3v2.2M8.5 10.3v2.2M1.5 5.5h2.2M1.5 8.5h2.2M10.3 5.5h2.2M10.3 8.5h2.2' }],
  ],
  lab: [
    ['path', { d: 'M5.4 2h3.2M5.8 2v3.3L2.6 11.4c-.3.5.1 1.1.7 1.1h7.4c.6 0 1-.6.7-1.1L8.2 5.3V2' }],
    ['path', { d: 'M4.3 9h5.4' }],
  ],
  telemetry: [
    ['path', { d: 'M1.4 7.5h2.4l1.5-4.1 2.2 7.2 1.7-4.4 1.2 1.3h2.2' }],
  ],
  engine: [
    ['circle', { cx: 7, cy: 7, r: 4.9, 'stroke-dasharray': '6.5 2.4' }],
    ['path', { d: 'M7 4.4l2.3 1.3v2.6L7 9.6 4.7 8.3V5.7z' }],
  ],
  control: [
    ['ellipse', { cx: 7, cy: 7, rx: 5.2, ry: 3.3, transform: 'rotate(-24 7 7)' }],
    ['ellipse', { cx: 7, cy: 7, rx: 2.6, ry: 1.6, transform: 'rotate(-24 7 7)' }],
    ['circle', { cx: 7, cy: 7, r: 0.9, fill: 'currentColor', stroke: 'none' }],
  ],
  stack: [
    ['path', { d: 'M7 2L12 4.6 7 7.2 2 4.6zM2 7.3L7 9.9l5-2.6M2 9.9L7 12.5l5-2.6' }],
  ],
  verify: [
    ['path', { d: 'M7 1.6l1.5 3.9 3.9 1.5-3.9 1.5L7 12.4 5.5 8.5 1.6 7l3.9-1.5z' }],
  ],
  live: [
    ['circle', { cx: 7, cy: 7, r: 1.7, fill: 'currentColor', stroke: 'none' }],
    ['path', { d: 'M4.2 4.2a4 4 0 0 0 0 5.6M9.8 4.2a4 4 0 0 1 0 5.6M2.3 2.3a6.6 6.6 0 0 0 0 9.4M11.7 2.3a6.6 6.6 0 0 1 0 9.4' }],
  ],
  'lab-exhibits': [
    ['rect', { x: 2.1, y: 2.1, width: 4.1, height: 4.1, rx: 0.7 }],
    ['rect', { x: 7.8, y: 2.1, width: 4.1, height: 4.1, rx: 0.7 }],
    ['rect', { x: 2.1, y: 7.8, width: 4.1, height: 4.1, rx: 0.7 }],
    ['path', { d: 'M9.85 7.9v4M7.85 9.9h4' }],
  ],
  'lab-bell': [
    ['path', { d: 'M2.2 3.2L7 7 2.2 10.8M11.8 3.2L7 7l4.8 3.8' }],
    ['circle', { cx: 7, cy: 7, r: 1.2, fill: 'currentColor', stroke: 'none' }],
  ],
  'lab-landauer': [
    ['path', { d: 'M2 9.2c1.2-2.2 2.4-2.2 3.6 0s2.4 2.2 3.6 0 2-2.2 2.8 0' }],
    ['path', { d: 'M3.5 5.4c.9-1.6 1.8-1.6 2.7 0s1.8 1.6 2.7 0 1.6-1.6 2.2 0' }],
    ['path', { d: 'M2 12h10' }],
  ],
  'lab-crypto': [
    ['rect', { x: 3.1, y: 6.2, width: 7.8, height: 5.8 }],
    ['path', { d: 'M4.8 6.2V4.4a2.2 2.2 0 0 1 4.4 0v1.8M7 8.4v1.7' }],
  ],
  'lab-spectral': [
    ['path', { d: 'M2 11.8h10M3.5 11.8V7.6M5.8 11.8V3.2M8.2 11.8V5.5M10.5 11.8V8.8' }],
  ],
  'lab-pi': [
    ['path', { d: 'M2.2 3.8h9.6M4.8 3.8v7.6M9.2 3.8v6.2c0 1 .5 1.5 1.4 1.5' }],
  ],
  'lab-quest': [
    ['circle', { cx: 7, cy: 7, r: 5.1 }],
    ['path', { d: 'M9.3 4.7L7.9 7.9 4.7 9.3 6.1 6.1z' }],
  ],
  'lab-zeta': [
    ['path', { d: 'M7 1.6v10.8' }],
    ['path', { d: 'M3.5 2.4v9.2M10.5 2.4v9.2', 'stroke-dasharray': '1.6 1.8' }],
    ['circle', { cx: 7, cy: 4.3, r: 1, fill: 'currentColor', stroke: 'none' }],
    ['circle', { cx: 7, cy: 7, r: 1, fill: 'currentColor', stroke: 'none' }],
    ['circle', { cx: 7, cy: 9.7, r: 1, fill: 'currentColor', stroke: 'none' }],
  ],
  'lab-v2': [
    ['path', { d: 'M7 1.7L12 5.4l-1.9 6.2H3.9L2 5.4z' }],
    ['path', { d: 'M7 1.7v4.9M2 5.4l5 1.2 5-1.2M3.9 11.6L7 6.6l3.1 5' }],
  ],
  'lab-silicon': [
    ['path', { d: 'M2 7h3.2M5.2 3.4v7.2M7.2 4.3v5.4M7.2 4.8h2.6V2.2M7.2 9.2h2.6v2.6M9.8 7h2.2' }],
  ],
  'lab-sweep': [
    ['circle', { cx: 7, cy: 7, r: 5.1 }],
    ['path', { d: 'M7 7L10.8 3.8M3.2 9.2c1.2-1.8 2.4-2.2 3.8-2.2 1.3 0 2.5-.6 3.7-2.2' }],
    ['circle', { cx: 7, cy: 7, r: 1.1, fill: 'currentColor', stroke: 'none' }],
  ],
  'lab-gap': [
    ['path', { d: 'M2 11.6h10M2 2.2h10M2 4.3h10' }],
    ['path', { d: 'M7 6v3.9M5.7 7.3L7 6l1.3 1.3M5.7 8.6L7 9.9l1.3-1.3' }],
  ],
  'lab-magic': [
    ['circle', { cx: 7, cy: 7, r: 5.2 }],
    ['path', { d: 'M7 2.2L11.8 7L7 11.8L2.2 7Z' }],
    ['circle', { cx: 9.7, cy: 4.3, r: 1.0, fill: 'currentColor', stroke: 'none' }],
  ],
  'lab-ym': [
    ['rect', { x: 2.3, y: 2.3, width: 9.4, height: 9.4 }],
    ['path', { d: 'M2.3 7h9.4M7 2.3v9.4' }],
    ['circle', { cx: 7, cy: 7, r: 1.2, fill: 'currentColor', stroke: 'none' }],
  ],
  'lab-cone': [
    ['path', { d: 'M2.6 2.9L11.4 11.1M11.4 2.9L2.6 11.1' }],
    ['ellipse', { cx: 7, cy: 2.9, rx: 4.4, ry: 1.2 }],
    ['ellipse', { cx: 7, cy: 11.1, rx: 4.4, ry: 1.2 }],
  ],
  'lab-chain': [
    ['path', { d: 'M3.2 7H5.4M8.6 7H10.8', 'stroke-dasharray': '1.1 1' }],
    ['circle', { cx: 2.1, cy: 7, r: 1.1 }],
    ['circle', { cx: 7, cy: 7, r: 1.6 }],
    ['circle', { cx: 11.9, cy: 7, r: 1.1, fill: 'currentColor' }],
  ],
  'lab-noise': [
    ['path', { d: 'M1.8 7H12.2', 'stroke-opacity': 0.55 }],
    ['path', { d: 'M1.8 7.6L3.6 5.4L5.2 8.8L7 3L8.8 10.6L10.6 4.8L12.2 7.4' }],
  ],
  'lab-regime': [
    ['circle', { cx: 4.5, cy: 7, r: 2.7 }],
    ['path', { d: 'M8.2 7H12.4M10.8 5.2L12.6 7L10.8 8.8' }],
  ],
  'lab-bits': [
    ['circle', { cx: 4.6, cy: 7, r: 2.8, fill: 'currentColor' }],
    ['path', { d: 'M9 4.4A4.4 4.4 0 0 1 9 9.6' }],
    ['path', { d: 'M11.2 3.2A6.6 6.6 0 0 1 11.2 10.8', 'stroke-opacity': 0.55 }],
  ],
  'lab-sixj': [
    ['path', { d: 'M7 1.8L12.2 11.4H1.8ZM7 1.8V8.2M1.8 11.4L7 8.2L12.2 11.4' }],
  ],
  'lab-foam': [
    ['ellipse', { cx: 7, cy: 3.2, rx: 4.6, ry: 1.5 }],
    ['ellipse', { cx: 7, cy: 10.8, rx: 4.6, ry: 1.5 }],
    ['path', { d: 'M2.4 3.2v7.6M11.6 3.2v7.6M7 4.7v7.6' }],
  ],
  'lab-sprinkle': [
    ['path', { d: 'M7 1.6L12.4 7L7 12.4L1.6 7Z' }],
    ...[[7, 4.2], [4.7, 7.2], [8.9, 6.7], [6.8, 9.8]].map(([cx, cy]) => ['circle', { cx, cy, r: 0.9, fill: 'currentColor', stroke: 'none' }]),
  ],
  'lab-posets': [
    ['path', { d: 'M7 3L3.2 7L7 11L10.8 7Z' }],
    ...[[7, 2.6], [3, 7], [11, 7], [7, 11.4]].map(([cx, cy]) => ['circle', { cx, cy, r: 1.2, fill: 'currentColor', stroke: 'none' }]),
  ],
  'lab-antiparticles': [
    ['circle', { cx: 3.7, cy: 7, r: 3 }],
    ['circle', { cx: 10.3, cy: 7, r: 3, 'stroke-opacity': 0.55 }],
    ['path', { d: 'M2.3 7H5.1M3.7 5.6V8.4M8.9 7H11.7' }],
  ],
  'lab-influence': [
    ['path', { d: 'M5.9 3.6L3.7 8.9M4.5 11H9.5M10.3 8.9L8.1 3.6' }],
    ...[[7, 2.4], [2.9, 10.6], [11.1, 10.6]].map(([cx, cy]) => ['circle', { cx, cy, r: 1.4, fill: 'currentColor', stroke: 'none' }]),
  ],
  'lab-order': [
    ['circle', { cx: 7, cy: 7, r: 4.5, 'stroke-dasharray': '5.8 3.6' }],
    ['path', { d: 'M9.6 2.5L11.2 4.3L8.8 4.8' }],
    ...[[7, 2.5], [3.1, 9.3], [10.9, 9.3]].map(([cx, cy]) => ['circle', { cx, cy, r: 1.35, fill: 'currentColor', stroke: 'none' }]),
  ],
  'lab-law': [
    ['path', { d: 'M2 11.6h10M2 2.4v9.2' }],
    ['path', { d: 'M2.2 3.2C4.6 3.5 7 7.6 11.8 10.6', 'stroke-dasharray': '1.8 1.2' }],
    ['path', { d: 'M2.2 5.4H5.4V8.8H8.6V11.4H11.8' }],
  ],
  'lab-which': [
    ['path', { d: 'M4.8 2L8.4 7L4.8 12L1.2 7Z' }],
    ['path', { d: 'M9.2 2C11.4 4.2 11.4 9.8 9.2 12C7 9.8 7 4.2 9.2 2Z', 'stroke-opacity': 0.72 }],
    ...[[4.8, 5.2], [4.8, 8.8], [9.2, 5.4], [9.2, 8.6]].map(([cx, cy]) => ['circle', { cx, cy, r: 0.9, fill: 'currentColor', stroke: 'none' }]),
  ],
  'lab-tent': [
    ['path', { d: 'M1.8 11.6L7 2.6L12.2 11.6' }],
    ['path', { d: 'M3.6 11.6L7 5.8L10.4 11.6', 'stroke-dasharray': '1.6 1.2' }],
    ['path', { d: 'M1.6 11.6h10.8' }],
  ],
  'lab-doors': [
    ['path', { d: 'M2.2 12V2.2H11.8V12' }],
    ['path', { d: 'M4.6 12V3.6L9.4 2.4V10.8L4.6 12' }],
    ['circle', { cx: 8.1, cy: 7.2, r: 0.75, fill: 'currentColor', stroke: 'none' }],
  ],
  'lab-break': [
    ['path', { d: 'M2 11.6h10M2 2.4v9.2' }],
    ['path', { d: 'M2.2 9.2H11.8', 'stroke-dasharray': '1.8 1.2' }],
    ['path', { d: 'M2.2 9.2C5.2 8.2 8.4 5.8 11.8 2.6' }],
  ],
  'lab-real': [
    ['path', { d: 'M4.2 11.4L2.2 7L4.2 2.6L6.2 7Z' }],
    ['path', { d: 'M8.4 10.6L11.6 3.4M11.6 10.6L8.4 3.4', 'stroke-opacity': 0.78 }],
    ...[[4.2, 2.6], [4.2, 11.4], [8.4, 3.4], [11.6, 3.4], [8.4, 10.6], [11.6, 10.6]].map(([cx, cy]) => ['circle', { cx, cy, r: 0.9, fill: 'currentColor', stroke: 'none' }]),
  ],
  goal: [
    ['circle', { cx: 7, cy: 7, r: 5.1 }],
    ['circle', { cx: 7, cy: 7, r: 2.6 }],
    ['circle', { cx: 7, cy: 7, r: 0.9, fill: 'currentColor', stroke: 'none' }],
  ],
  velocity: [
    ['path', { d: 'M2 11.6h10M3.2 11.6V8.6M5.7 11.6V6.2M8.2 11.6V4.2M10.7 11.6V2.4' }],
  ],
  dispatch: [
    ['path', { d: 'M2 7h2.6l1.3-3.2 1.9 6.4 1.4-3.2H12' }],
  ],
  expedition: [
    ['circle', { cx: 7, cy: 7, r: 5 }],
    ['path', { d: 'M9.2 4.8L7.8 7.8 4.8 9.2 6.2 6.2z' }],
  ],
  frontier: [
    ['path', { d: 'M7 2l4.4 5-4.4 5L2.6 7z' }],
    ['path', { d: 'M7 5v4M5 7h4' }],
  ],
  thread: [
    ['circle', { cx: 7, cy: 2.6, r: 1.2 }],
    ['circle', { cx: 7, cy: 7, r: 1.2 }],
    ['circle', { cx: 7, cy: 11.4, r: 1.2 }],
    ['path', { d: 'M7 3.8v2M7 8.2v2' }],
  ],
  matrix: [
    ['rect', { x: 2, y: 2, width: 10, height: 10 }],
    ['path', { d: 'M2 7h10M7 2v10' }],
  ],
  history: [
    ['path', { d: 'M2 11.6h10M2 2.4v9.2M3.3 9.2l2.4-2.5 2.1 1.4 3.4-4.5' }],
  ],
  milestone: [
    ['path', { d: 'M3.2 2.2v9.8M3.2 2.7h7.6l-1.5 2.4 1.5 2.4H3.2' }],
  ],
  audit: [
    ['path', { d: 'M7 1.7l4.6 1.7v3.4c0 2.9-1.9 4.8-4.6 5.6-2.7-.8-4.6-2.7-4.6-5.6V3.4z' }],
    ['path', { d: 'M5 7.1l1.4 1.4 2.8-3' }],
  ],
  areas: [
    ['circle', { cx: 7, cy: 7, r: 5 }],
    ['path', { d: 'M7 2v5l3.6 3.5' }],
  ],
  superopt: [
    ['path', { d: 'M8 1.6L3.2 7.8h3.6L6 12.4l4.8-6.2H7.2z' }],
  ],
  mutant: [
    ['path', { d: 'M7 1.7l4.6 1.7v3.4c0 2.9-1.9 4.8-4.6 5.6-2.7-.8-4.6-2.7-4.6-5.6V3.4z' }],
    ['path', { d: 'M5.2 5.2l3.6 3.6M8.8 5.2L5.2 8.8' }],
  ],
  pareto: [
    ['path', { d: 'M2.2 2.2v9.6h9.6' }],
    ['path', { d: 'M3.8 9.6c1.4-2.8 3.6-4.8 7.2-5.8' }],
    ['circle', { cx: 5.3, cy: 7.2, r: 1, fill: 'currentColor', stroke: 'none' }],
    ['circle', { cx: 8.4, cy: 4.8, r: 1, fill: 'currentColor', stroke: 'none' }],
  ],
  quorum: [
    ['circle', { cx: 7, cy: 7, r: 4.4 }],
    ['circle', { cx: 7, cy: 2.6, r: 1.1, fill: 'currentColor', stroke: 'none' }],
    ['circle', { cx: 11.4, cy: 7, r: 1.1, fill: 'currentColor', stroke: 'none' }],
    ['circle', { cx: 7, cy: 11.4, r: 1.1, fill: 'currentColor', stroke: 'none' }],
    ['circle', { cx: 2.6, cy: 7, r: 1.1, fill: 'currentColor', stroke: 'none' }],
  ],
  fleet: [
    ['rect', { x: 2, y: 2.4, width: 4.2, height: 3.4 }],
    ['rect', { x: 7.8, y: 2.4, width: 4.2, height: 3.4 }],
    ['rect', { x: 4.9, y: 8.2, width: 4.2, height: 3.4 }],
    ['path', { d: 'M4.1 5.8v1.2h5.8V5.8M7 7v1.2' }],
  ],
  redteam: [
    ['circle', { cx: 7, cy: 7, r: 4.3 }],
    ['path', { d: 'M7 1.3v2.2M7 10.5v2.2M1.3 7h2.2M10.5 7h2.2' }],
    ['path', { d: 'M5.6 5.6l2.8 2.8M8.4 5.6L5.6 8.4' }],
  ],
  wire: [
    ['rect', { x: 1.8, y: 3.8, width: 3.2, height: 6.4 }],
    ['rect', { x: 5.4, y: 3.8, width: 3.2, height: 6.4 }],
    ['rect', { x: 9, y: 3.8, width: 3.2, height: 6.4 }],
  ],
  council: [
    ['path', { d: 'M7 2v9.6M4.6 11.6h4.8M2.8 4.4h8.4' }],
    ['path', { d: 'M2.8 4.4L1.7 7.8h2.2zM11.2 4.4l-1.1 3.4h2.2z' }],
  ],
  web: [
    ['circle', { cx: 7, cy: 7, r: 5 }],
    ['ellipse', { cx: 7, cy: 7, rx: 2.3, ry: 5 }],
    ['path', { d: 'M2.2 5.4h9.6M2.2 8.6h9.6' }],
  ],
  build: [
    ['path', { d: 'M7 1.7l4.6 2.6v5.4L7 12.3 2.4 9.7V4.3z' }],
    ['path', { d: 'M2.4 4.3L7 6.9l4.6-2.6M7 6.9v5.4' }],
  ],
  agent: [
    ['path', { d: 'M7 1.7l1.4 3.9 3.9 1.4-3.9 1.4L7 12.3 5.6 8.4 1.7 7l3.9-1.4z' }],
  ],
  clock: [
    ['circle', { cx: 7, cy: 7, r: 5 }],
    ['path', { d: 'M7 4v3.2l2.3 1.5' }],
  ],
  basin: [
    ['ellipse', { cx: 7, cy: 7, rx: 5.2, ry: 3.6 }],
    ['ellipse', { cx: 7, cy: 7, rx: 2.5, ry: 1.7 }],
    ['circle', { cx: 7, cy: 7, r: 0.85, fill: 'currentColor', stroke: 'none' }],
  ],
});

export function createObsIcon(name, cls = 'vk-ico') {
  ensureVizKitCss();
  const svg = svgEl('svg', {
    class: cls,
    viewBox: '0 0 14 14',
    width: 13,
    height: 13,
    'aria-hidden': 'true',
  });
  const shapes = OBS_ICON_SPECS[name] || OBS_ICON_SPECS.goal;
  for (const [tag, attrs] of shapes) svg.appendChild(svgEl(tag, attrs));
  return svg;
}

export function decorateHeader(hdrEl, iconName, toneCls = '') {
  if (!hdrEl || hdrEl.dataset?.vkDecorated === '1') return;
  ensureVizKitCss();
  hdrEl.dataset.vkDecorated = '1';
  const target =
    hdrEl.classList.contains('eng-card-title') || hdrEl.classList.contains('j-sec-title')
      ? hdrEl
      : hdrEl.querySelector(':scope > span:first-child') || hdrEl;
  const ico = createObsIcon(iconName, `vk-hdr-ico${toneCls ? ' ' + toneCls : ''}`);
  target.classList.add('vk-hdr-title');
  target.prepend(ico);
}

// Crisp inline SVG progress bar (zero inline styles; strict CSP)
export function buildProgressBarSvg(pct, tone = 'pure', ariaLabel = '') {
  ensureVizKitCss();
  const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
  const svg = svgEl('svg', {
    class: 'vk-bar-svg',
    viewBox: '0 0 100 4',
    preserveAspectRatio: 'none',
    role: ariaLabel ? 'img' : null,
    'aria-label': ariaLabel || null,
    'aria-hidden': ariaLabel ? null : 'true',
  });
  svg.appendChild(svgEl('rect', { class: 'vk-bar-bg', x: 0, y: 0, width: 100, height: 4, rx: 1 }));
  if (clamped > 0) {
    svg.appendChild(svgEl('rect', { class: `vk-bar-fg vk-t-${tone}`, x: 0, y: 0, width: clamped.toFixed(2), height: 4, rx: 1 }));
  }
  return svg;
}

// Inline SVG mini-sparkline for goal cards (54x18)
export function buildMiniSparkSvg(values = [], tone = 'pure') {
  ensureVizKitCss();
  const clean = values.filter((v) => typeof v === 'number' && Number.isFinite(v));
  const W = 56;
  const H = 18;
  const svg = svgEl('svg', { class: 'vk-spark-svg', viewBox: `0 0 ${W} ${H}`, width: W, height: H, 'aria-hidden': 'true' });
  if (clean.length < 2) return svg;
  let min = Math.min(...clean);
  let max = Math.max(...clean);
  if (max === min) {
    min -= 1;
    max += 1;
  }
  const pad = 2.5;
  const pts = clean.map((v, i) => {
    const x = pad + ((W - pad * 2) * i) / (clean.length - 1);
    const y = pad + (H - pad * 2) * (1 - (v - min) / (max - min));
    return [x, y];
  });
  const d = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  svg.appendChild(svgEl('path', { class: `vk-spark-line vk-s-${tone}`, d }));
  const last = pts[pts.length - 1];
  svg.appendChild(svgEl('circle', { class: `vk-spark-dot vk-t-${tone}`, cx: last[0].toFixed(1), cy: last[1].toFixed(1), r: 2 }));
  return svg;
}

export function buildGoalStrip(goals = [], cls = '') {
  ensureVizKitCss();
  const grid = el('div', `vk-goal-grid${cls ? ' ' + cls : ''}`);
  for (const g of goals) {
    const tone = g.tone || 'pure';
    const card = el('div', `vk-goal-card vk-b-${tone}`);
    if (g.tipKey) card.dataset.tipKey = g.tipKey;
    const top = el('div', 'vk-goal-top');
    const lblWrap = el('span', 'vk-goal-lbl');
    if (g.icon) lblWrap.appendChild(createObsIcon(g.icon, `vk-goal-ico vk-c-${tone}`));
    lblWrap.appendChild(document.createTextNode(g.label || ''));
    top.appendChild(lblWrap);
    if (g.deltaText) top.appendChild(el('span', `vk-goal-delta vk-c-${g.deltaTone || tone}`, g.deltaText));

    const mid = el('div', 'vk-goal-mid');
    const valWrap = el('div', 'vk-goal-val-wrap');
    valWrap.appendChild(el('span', `vk-goal-val vk-c-${tone}`, g.valueText ?? '—'));
    if (g.subText) valWrap.appendChild(el('span', 'vk-goal-sub', g.subText));
    mid.appendChild(valWrap);
    if (Array.isArray(g.sparkValues) && g.sparkValues.length >= 2) {
      mid.appendChild(buildMiniSparkSvg(g.sparkValues, tone));
    }

    card.append(top, mid);
    // Without a number there is no share to draw, for example because no total is known.
    if (Number.isFinite(g.pct)) card.append(buildProgressBarSvg(g.pct, tone, g.ariaLabel || `${g.label}: ${g.valueText ?? '—'}`));
    grid.appendChild(card);
  }
  return grid;
}

/** A card's header: icon, title, and a line below it or a badge if there is one. */
function cardHeader({ title, icon, subtitle, stacked = false, badge = '', badgeCls = '' }) {
  const hdr = el('div', 'vk-card-hdr');
  const titleLine = el('span', 'vk-hdr-title');
  if (icon) titleLine.appendChild(createObsIcon(icon, 'vk-hdr-ico'));
  titleLine.appendChild(document.createTextNode(title));
  if (stacked) {
    const left = el('div', 'vk-hdr-stack');
    left.appendChild(titleLine);
    if (subtitle) left.appendChild(el('span', 'vk-hdr-sub', subtitle));
    hdr.appendChild(left);
  } else {
    hdr.appendChild(titleLine);
  }
  if (badge) hdr.appendChild(el('span', `pill ${badgeCls}`, badge));
  return hdr;
}

export function buildStackedBar({ title = '', icon = '', rightBadge = '', rightTone = 'muted', segments = [], onSelect = null, compact = false } = {}) {
  ensureVizKitCss();
  const wrap = el('div', `vk-stack-card${compact ? ' is-compact' : ''}`);
  if (title || rightBadge) wrap.appendChild(cardHeader({ title, icon, badge: rightBadge, badgeCls: rightTone === 'muted' ? 'pill-muted' : `c-${rightTone}` }));
  const isKnown = (s) => s.value != null && Number.isFinite(Number(s.value));
  const activeSegs = segments.filter((s) => isKnown(s) && Number(s.value) > 0);
  const total = activeSegs.reduce((a, s) => a + Number(s.value), 0) || 1;
  const W = 1000;
  const H = compact ? 8 : 10;
  const gap = activeSegs.length > 1 ? 3 : 0;
  const avail = W - gap * Math.max(0, activeSegs.length - 1);
  const svg = svgEl('svg', {
    class: 'vk-stack-svg',
    viewBox: `0 0 ${W} ${H}`,
    preserveAspectRatio: 'none',
    role: 'img',
    'aria-label': title || 'Distribution bar',
  });
  let x = 0;
  for (const s of activeSegs) {
    const w = Math.max(6, (Number(s.value) / total) * avail);
    const rect = svgEl('rect', {
      class: `vk-stack-seg vk-t-${s.tone || 'live'}${onSelect ? ' is-clickable' : ''}`,
      x: x.toFixed(1),
      y: 0,
      width: Math.min(w, W - x).toFixed(1),
      height: H,
      rx: 1.5,
    });
    if (onSelect) {
      rect.addEventListener('click', () => onSelect(s));
    }
    svg.appendChild(rect);
    x += w + gap;
  }
  wrap.appendChild(svg);

  const legend = el('div', 'vk-stack-legend');
  for (const s of segments) {
    const share = isKnown(s) ? `${s.value} (${Math.round((Number(s.value) / total) * 100)}%)` : '—';
    const item = onSelect ? el('button', `vk-leg-chip${s.active ? ' is-active' : ''}`) : el('span', 'vk-leg-chip');
    if (onSelect) item.type = 'button';
    const dot = svgEl('svg', { class: 'vk-dot-svg', viewBox: '0 0 8 8', width: 7, height: 7, 'aria-hidden': 'true' });
    dot.appendChild(svgEl('rect', { class: `vk-t-${s.tone || 'live'}`, x: 1, y: 1, width: 6, height: 6, rx: 1 }));
    item.append(
      dot,
      el('span', 'vk-leg-lbl', s.label),
      el('span', `vk-leg-val vk-c-${s.tone || 'live'}`, s.valueText ?? share)
    );
    if (onSelect) item.addEventListener('click', () => onSelect(s));
    legend.appendChild(item);
  }
  wrap.appendChild(legend);
  return wrap;
}

// Interactive bar / paired-bar / signed-delta waterfall histogram with zero-jitter inline readout
export function buildBarHistogram({
  title = '',
  icon = '',
  subtitle = '',
  badge = '',
  badgeCls = 'c-live',
  tabs = null,
  activeTabKey = '',
  onTabChange = null,
  items = [],
  signed = false,
  paired = false,
  logScale = false,
  height = 128,
  formatVal = (v) => String(v),
  onSelect = null,
  emptyText = 'No telemetry observations available yet.',
} = {}) {
  ensureVizKitCss();
  const card = el('div', 'vk-chart-card');
  const hdr = cardHeader({ title, icon, subtitle, stacked: true });

  const right = el('div', 'vk-hdr-right');
  if (Array.isArray(tabs) && tabs.length) {
    const grp = el('div', 'flag-group g-seg');
    for (const t of tabs) {
      const b = el('button', `fbtn${t.key === activeTabKey ? ' active' : ''}`, t.label);
      b.type = 'button';
      if (onTabChange) b.addEventListener('click', () => onTabChange(t.key));
      grp.appendChild(b);
    }
    right.appendChild(grp);
  }
  if (badge) right.appendChild(el('span', `pill ${badgeCls}`, badge));
  hdr.appendChild(right);
  card.appendChild(hdr);

  if (!items.length) {
    card.appendChild(el('div', 'vk-empty', emptyText));
    return card;
  }

  // A bar without a value is not drawn and reads as a dash.
  const isKnown = (v) => v != null && Number.isFinite(Number(v));
  const valueText = (item) => item.readoutVal || (isKnown(item.value) ? formatVal(item.value) : '—');
  const readout = el('div', 'vk-readout');
  const setReadout = (item) => {
    readout.replaceChildren(
      el('span', 'vk-ro-lbl', item.fullLabel || item.label || ''),
      el('span', `vk-ro-val vk-c-${item.tone || 'live'}`, valueText(item)),
      item.detail ? el('span', 'vk-ro-det', item.detail) : el('span', 'vk-ro-det', '')
    );
  };
  const defaultIdx = Math.max(0, items.findIndex((it) => it.highlight) >= 0 ? items.findIndex((it) => it.highlight) : items.length - 1);
  setReadout(items[defaultIdx]);
  card.appendChild(readout);

  const plotW = 1000;
  const plotH = 100;
  const isCompact = height <= 96;
  const svg = svgEl('svg', {
    class: `vk-bar-chart-svg${isCompact ? ' is-compact' : ''}`,
    viewBox: `0 0 ${plotW} ${plotH}`,
    preserveAspectRatio: 'none',
    role: 'img',
    'aria-label': title || 'Histogram',
  });

  const scaleVal = (v) => (logScale ? Math.log10(Math.max(1, Math.abs(v)) + 1) : Math.abs(v));
  let maxMag = 1;
  for (const it of items) {
    if (paired) {
      maxMag = Math.max(maxMag, scaleVal(it.baseValue || 0), scaleVal(it.optValue || 0));
    } else {
      maxMag = Math.max(maxMag, scaleVal(it.value || 0));
    }
  }

  const zeroY = signed ? plotH * 0.5 : plotH;
  const yAxis = el('div', 'vk-yaxis');
  for (const frac of [1, 0.5, 0]) {
    const gy = (plotH * (1 - frac)).toFixed(1);
    svg.appendChild(
      svgEl('line', {
        class: frac === (signed ? 0.5 : 0) ? 'vk-axis-zero' : 'vk-gridline',
        x1: 0,
        y1: gy,
        x2: plotW,
        y2: gy,
        'vector-effect': 'non-scaling-stroke',
      })
    );
    let lblTxt = '0';
    if (signed) {
      lblTxt = frac === 0.5 ? '0' : frac === 1 ? `+${formatVal(maxMag)}` : `-${formatVal(maxMag)}`;
    } else {
      const raw = logScale ? Math.round(Math.pow(10, maxMag * frac) - 1) : maxMag * frac;
      lblTxt = frac === 0 ? '0' : formatVal(Math.round(raw * 10) / 10);
    }
    yAxis.appendChild(el('span', 'vk-y-tick', lblTxt));
  }

  const n = items.length;
  const slotW = plotW / n;
  const labelStep = n > 12 ? Math.ceil(n / 8) : 1;
  const xAxis = el('div', 'vk-xaxis');

  for (let i = 0; i < n; i++) {
    const it = items[i];
    const x0 = i * slotW;
    const g = svgEl('g', {
      class: `vk-bar-group${onSelect ? ' is-clickable' : ''}`,
      tabindex: '0',
      role: onSelect ? 'button' : 'img',
      'aria-label': `${it.fullLabel || it.label}: ${valueText(it)}`,
    });

    if (paired) {
      const bw = Math.max(10, Math.min(64, slotW * 0.28));
      const gap = Math.min(10, slotW * 0.04);
      const cx = x0 + slotW * 0.5;
      for (const [value, cls, x] of [
        [it.baseValue, 'vk-t-muted', cx - bw - gap * 0.5],
        [it.optValue, `vk-t-${it.tone || 'pure'}`, cx + gap * 0.5],
      ]) {
        if (!isKnown(value)) continue;
        const h = Math.max(3, (scaleVal(value) / maxMag) * (plotH - 4));
        g.appendChild(svgEl('rect', { class: cls, x: x.toFixed(1), y: (zeroY - h).toFixed(1), width: bw.toFixed(1), height: h.toFixed(1) }));
      }
    } else if (isKnown(it.value)) {
      const bw = Math.max(10, Math.min(96, slotW * 0.54));
      const bx = x0 + (slotW - bw) * 0.5;
      const val = Number(it.value);
      const h = val === 0 ? 1.5 : Math.max(3, (scaleVal(val) / maxMag) * (signed ? plotH * 0.46 : plotH - 4));
      const by = signed ? (val >= 0 ? zeroY - h : zeroY) : zeroY - h;
      g.appendChild(svgEl('rect', { class: `vk-t-${it.tone || 'live'}`, x: bx.toFixed(1), y: by.toFixed(1), width: bw.toFixed(1), height: h.toFixed(1) }));
    }

    // Full-slot invisible hit target for easy hover/click
    g.appendChild(svgEl('rect', { class: 'vk-hit', x: x0.toFixed(1), y: 0, width: slotW.toFixed(1), height: plotH }));

    const xSlot = el('span', `vk-x-slot${onSelect ? ' is-clickable' : ''}`);
    if (i % labelStep === 0 || i === n - 1) {
      if (paired && it.deltaTag) {
        xSlot.appendChild(el('span', 'vk-x-delta vk-c-pure', it.deltaTag));
      }
      xSlot.appendChild(el('span', 'vk-x-lbl', String(it.label || `#${i + 1}`)));
    }
    xSlot.addEventListener('mouseenter', () => setReadout(it));
    if (onSelect) xSlot.addEventListener('click', () => onSelect(it));
    xAxis.appendChild(xSlot);

    g.addEventListener('mouseenter', () => setReadout(it));
    g.addEventListener('focus', () => setReadout(it));
    if (onSelect) {
      g.addEventListener('click', () => onSelect(it));
      g.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          onSelect(it);
        }
      });
    }
    svg.appendChild(g);
  }

  const plotGrid = el('div', 'vk-hist-grid');
  plotGrid.append(yAxis, svg, xAxis);
  card.appendChild(plotGrid);
  return card;
}

// Interactive OLED scatter plot
export function buildScatterPlot({
  title = '',
  icon = '',
  subtitle = '',
  badge = '',
  badgeCls = 'c-live',
  points = [],
  xLabel = 'X',
  yLabel = 'Y',
  selectedId = null,
  onSelect = null,
  width = 580,
  height = 176,
} = {}) {
  ensureVizKitCss();
  const card = el('div', 'vk-chart-card');
  card.appendChild(cardHeader({ title, icon, subtitle, stacked: true, badge, badgeCls }));

  if (!points.length) {
    card.appendChild(el('div', 'vk-empty', 'No points populated yet.'));
    return card;
  }

  const readout = el('div', 'vk-readout');
  const setReadout = (pt) => {
    readout.replaceChildren(
      el('span', 'vk-ro-lbl', pt.label || ''),
      el('span', `vk-ro-val vk-c-${pt.tone || 'live'}`, pt.valText || ''),
      el('span', 'vk-ro-det', pt.detail || '')
    );
  };
  const initPt = points.find((p) => p.id === selectedId) || points[0];
  setReadout(initPt);
  card.appendChild(readout);

  const padL = 42;
  const padR = 16;
  const padT = 14;
  const padB = 26;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const xs = points.map((p) => Number(p.x) || 0);
  const ys = points.map((p) => Number(p.y) || 0);
  const xMin = Math.min(0, ...xs);
  const xMax = Math.max(1, ...xs) * 1.06;
  const yMin = Math.min(0, ...ys);
  const yMax = Math.max(1, ...ys) * 1.06;
  const mapX = (v) => padL + ((v - xMin) / Math.max(1e-6, xMax - xMin)) * plotW;
  const mapY = (v) => padT + plotH * (1 - (v - yMin) / Math.max(1e-6, yMax - yMin));

  const svg = svgEl('svg', { class: 'vk-chart-svg is-scatter', viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': title });
  for (const frac of [0, 0.5, 1]) {
    const gy = (padT + plotH * (1 - frac)).toFixed(1);
    svg.appendChild(svgEl('line', { class: frac === 0 ? 'vk-axis-zero' : 'vk-gridline', x1: padL, y1: gy, x2: width - padR, y2: gy }));
    const yv = yMin + (yMax - yMin) * frac;
    const yt = svgEl('text', { class: 'vk-axis-lbl', x: padL - 5, y: Number(gy) + 3, 'text-anchor': 'end' });
    yt.textContent = yv.toFixed(2);
    svg.appendChild(yt);

    const gx = (padL + plotW * frac).toFixed(1);
    svg.appendChild(svgEl('line', { class: 'vk-gridline', x1: gx, y1: padT, x2: gx, y2: padT + plotH }));
    const xv = xMin + (xMax - xMin) * frac;
    const xt = svgEl('text', { class: 'vk-axis-lbl', x: gx, y: height - 10, 'text-anchor': 'middle' });
    xt.textContent = xv.toFixed(2);
    svg.appendChild(xt);
  }
  const axX = svgEl('text', { class: 'vk-axis-title', x: padL + plotW * 0.5, y: height - 1, 'text-anchor': 'middle' });
  axX.textContent = xLabel;
  svg.appendChild(axX);
  const axY = svgEl('text', { class: 'vk-axis-title', x: 10, y: padT + plotH * 0.5, 'text-anchor': 'middle', transform: `rotate(-90 10 ${padT + plotH * 0.5})` });
  axY.textContent = yLabel;
  svg.appendChild(axY);

  for (const pt of points) {
    const cx = mapX(Number(pt.x) || 0).toFixed(1);
    const cy = mapY(Number(pt.y) || 0).toFixed(1);
    const isSel = selectedId !== null && selectedId === pt.id;
    const g = svgEl('g', {
      class: `vk-pt-group${onSelect ? ' is-clickable' : ''}`,
      tabindex: '0',
      role: onSelect ? 'button' : 'img',
      'aria-label': `${pt.label} · ${pt.valText}`,
    });
    if (isSel) {
      g.appendChild(svgEl('circle', { class: 'vk-pt-halo', cx, cy, r: 9 }));
    }
    g.appendChild(svgEl('circle', { class: `vk-pt-dot vk-t-${pt.tone || 'live'}`, cx, cy, r: isSel ? 5.5 : 4.3 }));
    g.appendChild(svgEl('circle', { class: 'vk-hit', cx, cy, r: 10 }));
    g.addEventListener('mouseenter', () => setReadout(pt));
    g.addEventListener('focus', () => setReadout(pt));
    if (onSelect) {
      g.addEventListener('click', () => onSelect(pt));
      g.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          onSelect(pt);
        }
      });
    }
    svg.appendChild(g);
  }

  const svgWrap = el('div', 'vk-svg-wrap');
  svgWrap.appendChild(svg);
  card.appendChild(svgWrap);
  return card;
}

// Connected horizontal milestone / gate / wave pipeline track
export function buildGateStepper({ title = '', icon = '', badge = '', badgeCls = 'c-live', steps = [], onSelect = null } = {}) {
  ensureVizKitCss();
  const wrap = el('div', 'vk-stepper-card');
  if (title || badge) wrap.appendChild(cardHeader({ title, icon, badge, badgeCls }));
  const rail = el('div', 'vk-step-rail');
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    const tone = s.tone || (s.status === 'pass' ? 'pure' : s.status === 'active' ? 'live' : s.status === 'warn' ? 'sorry' : 'muted');
    const node = onSelect ? el('button', `vk-step-node vk-b-${tone}${s.selected ? ' is-selected' : ''}`) : el('div', `vk-step-node vk-b-${tone}`);
    if (onSelect) {
      node.type = 'button';
      node.addEventListener('click', () => onSelect(s, i));
    }
    const head = el('div', 'vk-step-head');
    head.appendChild(el('span', `vk-step-code vk-c-${tone}`, s.code || `#${i + 1}`));
    if (s.statusLabel) head.appendChild(el('span', `vk-step-st vk-c-${tone}`, s.statusLabel));
    node.appendChild(head);
    node.appendChild(el('span', 'vk-step-lbl', s.label || ''));
    if (s.sub) node.appendChild(el('span', 'vk-step-sub', s.sub));
    rail.appendChild(node);
  }
  wrap.appendChild(rail);
  return wrap;
}

// Compact chamfered status tile matrix (e.g. 11/11 HW mutants, 8-region PMP lock ribbon)
export function buildMatrixTiles({ title = '', icon = '', badge = '', badgeCls = 'c-pure', tiles = [], onSelect = null } = {}) {
  ensureVizKitCss();
  const wrap = el('div', 'vk-matrix-card');
  if (title || badge) wrap.appendChild(cardHeader({ title, icon, badge, badgeCls }));
  const grid = el('div', 'vk-tile-grid');
  for (const t of tiles) {
    const tone = t.tone || 'pure';
    const tile = onSelect ? el('button', `vk-tile vk-b-${tone}`) : el('div', `vk-tile vk-b-${tone}`);
    if (onSelect) {
      tile.type = 'button';
      tile.addEventListener('click', () => onSelect(t));
    }
    if (t.title) tile.title = t.title;
    const top = el('span', 'vk-tile-top');
    if (t.icon) top.appendChild(createObsIcon(t.icon, `vk-tile-ico vk-c-${tone}`));
    top.appendChild(el('span', `vk-tile-code vk-c-${tone}`, t.code || ''));
    tile.append(top, el('span', 'vk-tile-lbl', t.label || ''));
    grid.appendChild(tile);
  }
  wrap.appendChild(grid);
  return wrap;
}
