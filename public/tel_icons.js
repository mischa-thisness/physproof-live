// PhysProof Live — CSP-Safe Inline SVG Hardware Iconography, Telemetry Glyphs & Country/US-State Flags
// Pure DOM SVG (zero external images, zero innerHTML, works identically on Windows/macOS/Linux OLED).

const SVG_NS = 'http://www.w3.org/2000/svg';

export function svgNode(tag, attrs = {}) {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  return n;
}

const iconSvg = (cls) => svgNode('svg', { class: cls, viewBox: '0 0 16 16', width: 13, height: 13, 'aria-hidden': 'true' });

const TEL_ICON_SHAPES = {
  cpu: [
    ['rect', { x: 4, y: 4, width: 8, height: 8, rx: 1 }],
    ['rect', { x: 6.4, y: 6.4, width: 3.2, height: 3.2 }],
    ['path', { d: 'M6 1.5v2.5M10 1.5v2.5M6 12v2.5M10 12v2.5M1.5 6h2.5M1.5 10h2.5M12 6h2.5M12 10h2.5' }],
  ],
  gpu: [
    ['rect', { x: 1.5, y: 3.5, width: 13, height: 8.5, rx: 1.2 }],
    ['circle', { cx: 5.5, cy: 7.75, r: 2.1 }],
    ['circle', { cx: 10.6, cy: 7.75, r: 2.1 }],
    ['path', { d: 'M3.5 12v2M6 12v2M10 12v1.6' }],
  ],
  tpu: [
    ['rect', { x: 2, y: 2, width: 12, height: 12, rx: 1.4 }],
    ['path', { d: 'M6 2v12M10 2v12M2 6h12M2 10h12' }],
  ],
  ram: [
    ['rect', { x: 1.5, y: 4.5, width: 13, height: 6.5, rx: 1 }],
    ['path', { d: 'M4 7v2M7 7v2M10 7v2M12.5 7v2M3.5 11v2M6.5 11v2M9.5 11v2M12.5 11v2' }],
  ],
  disk: [
    ['rect', { x: 2, y: 3, width: 12, height: 10, rx: 1.4 }],
    ['path', { d: 'M2 9.5h12M10.8 11.2h1.2M4.5 6.2h5' }],
  ],
  os: [
    ['rect', { x: 2, y: 2.5, width: 12, height: 11, rx: 1.4 }],
    ['path', { d: 'M2 5.5h12M4.8 8.3l1.8 1.5-1.8 1.5M8 11.3h3.2' }],
  ],
  windows: [
    ['rect', { x: 2.2, y: 2.2, width: 5, height: 5, rx: 0.4 }],
    ['rect', { x: 8.8, y: 2.2, width: 5, height: 5, rx: 0.4 }],
    ['rect', { x: 2.2, y: 8.8, width: 5, height: 5, rx: 0.4 }],
    ['rect', { x: 8.8, y: 8.8, width: 5, height: 5, rx: 0.4 }],
  ],
  macos: [
    ['rect', { x: 2.2, y: 2.5, width: 11.6, height: 8.2, rx: 1.2 }],
    ['path', { d: 'M1.2 12.8h13.6' }],
  ],
  linux: [
    ['circle', { cx: 8, cy: 5, r: 2.4 }],
    ['path', { d: 'M4.5 13.2c0-2.6 1.5-4.8 3.5-4.8s3.5 2.2 3.5 4.8M5.8 13.2h4.4' }],
  ],
  android: [
    ['path', { d: 'M4.2 9.2a3.8 3.8 0 0 1 7.6 0v3.5H4.2zM5.6 4.2L4.3 2.3M10.4 4.2l1.3-1.9' }],
    ['circle', { cx: 6.4, cy: 7.4, r: 0.55 }],
    ['circle', { cx: 9.6, cy: 7.4, r: 0.55 }],
  ],
  desktop: [
    ['rect', { x: 1.8, y: 2.4, width: 12.4, height: 8.4, rx: 1.1 }],
    ['path', { d: 'M5.5 13.5h5M8 10.8v2.7' }],
  ],
  phone: [
    ['rect', { x: 4.5, y: 1.8, width: 7, height: 12.4, rx: 1.3 }],
    ['path', { d: 'M7 12.2h2' }],
  ],
  tablet: [
    ['rect', { x: 2.8, y: 2.2, width: 10.4, height: 11.6, rx: 1.2 }],
    ['path', { d: 'M7 11.8h2' }],
  ],
  agent: [
    ['path', { d: 'M8 1.8l1.6 4.6L14.2 8l-4.6 1.6L8 14.2l-1.6-4.6L1.8 8l4.6-1.6z' }],
  ],
  bot: [
    ['rect', { x: 3, y: 5, width: 10, height: 7.5, rx: 1.5 }],
    ['path', { d: 'M8 2.2V5M6 8.5h.01M10 8.5h.01M5.8 10.8h4.4' }],
  ],
  globe: [
    ['circle', { cx: 8, cy: 8, r: 6 }],
    ['ellipse', { cx: 8, cy: 8, rx: 2.8, ry: 6 }],
    ['path', { d: 'M2.3 6h11.4M2.3 10h11.4' }],
  ],
  bolt: [
    ['path', { d: 'M9 1.6L3.6 9h4.2L7 14.4 12.4 7H8.2z' }],
  ],
  target: [
    ['circle', { cx: 8, cy: 8, r: 5.8 }],
    ['circle', { cx: 8, cy: 8, r: 2.7 }],
    ['circle', { cx: 8, cy: 8, r: 0.7 }],
  ],
  tree: [
    ['circle', { cx: 4, cy: 3.5, r: 1.6 }],
    ['circle', { cx: 12, cy: 4.5, r: 1.6 }],
    ['circle', { cx: 12, cy: 12, r: 1.6 }],
    ['path', { d: 'M4 5.1v6.9h6.4M4 4.5h6.4' }],
  ],
  gauge: [
    ['path', { d: 'M2.5 11.8a6 6 0 1 1 11 0M8 8.8l3-3' }],
    ['circle', { cx: 8, cy: 9.2, r: 1 }],
  ],
  shield: [
    ['path', { d: 'M8 1.8l5.2 2.1v4.2c0 3.2-2.2 5.4-5.2 6.3-3-.9-5.2-3.1-5.2-6.3V3.9z' }],
    ['path', { d: 'M5.7 8.1l1.6 1.6 3.1-3.3' }],
  ],
  cloud: [
    ['path', { d: 'M4.5 12.2h7.6a2.6 2.6 0 0 0 .4-5.1A4 4 0 0 0 4.9 6 2.8 2.8 0 0 0 4.5 12.2z' }],
  ],
  split: [
    ['rect', { x: 2, y: 2.2, width: 12, height: 11.6, rx: 1.2 }],
    ['path', { d: 'M2 8h12' }],
  ],
};

export function createTelIcon(name, cls = 'tel-ico') {
  const svg = iconSvg(cls);
  const shapes = TEL_ICON_SHAPES[name] || TEL_ICON_SHAPES.cpu;
  for (const [tag, attrs] of shapes) svg.appendChild(svgNode(tag, attrs));
  return svg;
}

export function classifyMachineSpec(host = {}) {
  const acc = String(host.accelerator || '').trim();
  const tier = String(host.runtime_tier || '').trim();
  const mach = String(host.machine_type || '').trim();
  const cpu = String(host.cpu_model || '').trim();
  const prov = String(host.provider || '').trim();
  const distro = String(host.distro || '').trim();
  const runId = String(host.run_id || '').trim();
  const lowAll = `${acc} ${tier} ${mach} ${prov}`.toLowerCase();

  // Check local workstations BEFORE cloud GPU so a local RTX 5090 / Apple Silicon rig renders as LOCAL workstation
  if (/\blocal\b|workstation/i.test(`${prov} ${tier} ${mach}`) || /^local-/i.test(runId)) {
    if (/apple|mac|darwin/i.test(`${cpu} ${distro} ${tier} ${mach}`)) {
      return { kind: 'workstation', icon: 'macos', tone: 'is-mac', label: tier || 'Local Mac', shortKind: 'LOCAL MAC' };
    }
    if (/linux|ubuntu|debian|arch/i.test(`${distro} ${tier} ${mach}`) && !/windows|win/i.test(`${distro} ${tier} ${mach}`)) {
      return { kind: 'workstation', icon: 'linux', tone: 'is-gpu', label: tier || 'Local Linux', shortKind: 'LOCAL LINUX' };
    }
    return { kind: 'workstation', icon: 'desktop', tone: 'is-gpu', label: tier || 'Local Workstation', shortKind: 'LOCAL PC' };
  }
  if (/\btpu\b/.test(lowAll)) {
    const label = acc && !/^none\b/i.test(acc) ? acc : tier || 'Cloud TPU';
    return { kind: 'tpu', icon: 'tpu', tone: 'is-tpu', label, shortKind: 'TPU' };
  }
  if ((acc && !/^none\b/i.test(acc)) || /\b(a100|h100|l4|t4|v100|rtx|gpu|geforce|quadro|blackwell)\b/i.test(lowAll)) {
    const label = acc && !/^none\b/i.test(acc) ? acc : tier || 'Cloud GPU';
    return { kind: 'gpu', icon: 'gpu', tone: 'is-gpu', label, shortKind: 'GPU' };
  }
  if (/apple|mac|darwin/i.test(`${cpu} ${distro} ${prov}`)) {
    return { kind: 'workstation', icon: 'macos', tone: 'is-mac', label: tier || 'Apple Silicon', shortKind: 'MAC' };
  }
  if (/windows|legion/i.test(`${distro} ${prov}`)) {
    return { kind: 'workstation', icon: 'desktop', tone: 'is-gpu', label: tier || 'Workstation', shortKind: 'PC' };
  }
  return {
    kind: 'cpu',
    icon: 'cpu',
    tone: 'is-cpu',
    label: tier || (mach ? mach : 'CPU High-RAM'),
    shortKind: /high-?ram/i.test(lowAll) ? 'CPU HiRAM' : 'CPU VM',
  };
}

// GCP zone/region & Cloudflare state/region resolver -> canonical US 2-letter state code
const GCP_ZONE_TO_STATE = {
  'us-central1': 'IA',
  'us-west1': 'OR',
  'us-west2': 'CA',
  'us-west3': 'UT',
  'us-west4': 'NV',
  'us-east1': 'SC',
  'us-east4': 'VA',
  'us-east5': 'OH',
  'us-south1': 'TX',
  'northamerica-northeast1': '',
  'northamerica-northeast2': '',
};

const STATE_NAME_TO_CODE = {
  iowa: 'IA',
  oregon: 'OR',
  washington: 'WA',
  california: 'CA',
  virginia: 'VA',
  'south carolina': 'SC',
  texas: 'TX',
  nevada: 'NV',
  ohio: 'OH',
  illinois: 'IL',
  'new york': 'NY',
  'new jersey': 'NJ',
  pennsylvania: 'PA',
  'north carolina': 'NC',
  massachusetts: 'MA',
  florida: 'FL',
  colorado: 'CO',
  arizona: 'AZ',
  georgia: 'GA',
  utah: 'UT',
  'council bluffs': 'IA',
  'the dalles': 'OR',
  seattle: 'WA',
  'port townsend': 'WA',
  ashburn: 'VA',
  'moncks corner': 'SC',
  dallas: 'TX',
  chicago: 'IL',
  'los angeles': 'CA',
  'san jose': 'CA',
  'las vegas': 'NV',
  columbus: 'OH',
  atlanta: 'GA',
  pittsburgh: 'PA',
  philadelphia: 'PA',
  charlotte: 'NC',
  boston: 'MA',
  miami: 'FL',
  denver: 'CO',
  phoenix: 'AZ',
  newark: 'NJ',
};

const STATE_CODE_NAMES = {
  IA: 'Iowa',
  OR: 'Oregon',
  WA: 'Washington',
  CA: 'California',
  VA: 'Virginia',
  SC: 'South Carolina',
  TX: 'Texas',
  NV: 'Nevada',
  OH: 'Ohio',
  IL: 'Illinois',
  NY: 'New York',
  NJ: 'New Jersey',
  PA: 'Pennsylvania',
  NC: 'North Carolina',
  MA: 'Massachusetts',
  FL: 'Florida',
  CO: 'Colorado',
  AZ: 'Arizona',
  GA: 'Georgia',
  UT: 'Utah',
};

const COLO_TO_STATE = {
  SEA: 'WA',
  PDX: 'OR',
  SJC: 'CA',
  LAX: 'CA',
  SFO: 'CA',
  ORD: 'IL',
  DFW: 'TX',
  IAH: 'TX',
  IAD: 'VA',
  ATL: 'GA',
  EWR: 'NJ',
  JFK: 'NY',
  PIT: 'PA',
  PHL: 'PA',
  CLT: 'NC',
  BOS: 'MA',
  MIA: 'FL',
  DEN: 'CO',
  PHX: 'AZ',
  LAS: 'NV',
  CMH: 'OH',
  SLC: 'UT',
  OMA: 'IA',
};

/**
 * State of a "city, state" text. The last part decides, and it must be the whole name: "West Virginia" is not Virginia, and
 * "Columbus, Indiana" is not in Ohio.
 */
function stateCodeOfPlace(place) {
  const last = place.toLowerCase().split(',').map((part) => part.trim()).filter((part) => part && !/^(us|usa|united states)$/.test(part)).pop() || '';
  return STATE_NAME_TO_CODE[last] || (STATE_CODE_NAMES[last.toUpperCase()] ? last.toUpperCase() : '');
}

export function resolveUsStateCode(info = {}) {
  const zone = String(info.gcp_zone || info.zone || '').toLowerCase();
  for (const [pfx, code] of Object.entries(GCP_ZONE_TO_STATE)) {
    if (zone && zone.startsWith(pfx)) return code;
  }
  const country = String(info.country || '').trim().toUpperCase();
  if (country.length === 2 && country !== 'US') return '';
  // The first field that is filled in decides: with the region "District of Columbia", the city "Washington" is not the state.
  const place = [info.gcp_region, info.region, info.city].map((v) => String(v || '').trim()).find(Boolean);
  if (place) return stateCodeOfPlace(place);
  const colo = String(info.edge_colo || info.colo || '').toUpperCase();
  if ((!country || country === 'US') && colo && COLO_TO_STATE[colo]) {
    return COLO_TO_STATE[colo];
  }
  return '';
}

export function resolveZoneGeoMeta(info = {}) {
  let country = String(info.country || '').trim().toUpperCase();
  const state = resolveUsStateCode(info);
  if (!country && state) country = 'US';
  return {
    country: country.length === 2 ? country : '',
    state,
    stateName: state ? (STATE_CODE_NAMES[state] || state) : '',
  };
}

function makeFlagSvg(title) {
  const svg = svgNode('svg', {
    class: 'tel-flag-svg',
    viewBox: '0 0 18 12',
    width: 16,
    height: 11,
    role: 'img',
    'aria-label': title,
  });
  const t = svgNode('title');
  t.textContent = title;
  svg.appendChild(t);
  return svg;
}

export function createCountryFlagSvg(codeRaw) {
  const code = String(codeRaw || '').trim().toUpperCase();
  if (!code || code.length !== 2) return null;
  const svg = makeFlagSvg(`Country: ${code}`);
  const add = (tag, attrs) => svg.appendChild(svgNode(tag, attrs));

  if (code === 'US') {
    add('rect', { width: 18, height: 12, fill: '#b22234' });
    for (const y of [1.85, 5.55, 9.25]) add('rect', { y, width: 18, height: 1.85, fill: '#f8fafc' });
    add('rect', { width: 7.8, height: 6.5, fill: '#1e3a8a' });
    for (const [cx, cy] of [[1.8, 1.8], [3.9, 1.8], [6, 1.8], [2.8, 3.3], [5, 3.3], [1.8, 4.8], [3.9, 4.8], [6, 4.8]]) {
      add('circle', { cx, cy, r: 0.45, fill: '#f8fafc' });
    }
  } else if (code === 'CA') {
    add('rect', { width: 18, height: 12, fill: '#f8fafc' });
    add('rect', { width: 4.5, height: 12, fill: '#dc2626' });
    add('rect', { x: 13.5, width: 4.5, height: 12, fill: '#dc2626' });
    add('path', { d: 'M9 2.6l1 2.2 1.8-.4-.8 2 1.2 1-2.5.4.2 1.7H8.1l.2-1.7-2.5-.4 1.2-1-.8-2 1.8.4z', fill: '#dc2626' });
  } else if (code === 'GB' || code === 'UK') {
    add('rect', { width: 18, height: 12, fill: '#1e3a8a' });
    add('path', { d: 'M0 0l18 12M18 0L0 12', stroke: '#f8fafc', 'stroke-width': 2.2 });
    add('path', { d: 'M0 0l18 12M18 0L0 12', stroke: '#dc2626', 'stroke-width': 1 });
    add('path', { d: 'M9 0v12M0 6h18', stroke: '#f8fafc', 'stroke-width': 3.2 });
    add('path', { d: 'M9 0v12M0 6h18', stroke: '#dc2626', 'stroke-width': 1.8 });
  } else if (code === 'DE') {
    add('rect', { width: 18, height: 4, fill: '#111827' });
    add('rect', { y: 4, width: 18, height: 4, fill: '#dc2626' });
    add('rect', { y: 8, width: 18, height: 4, fill: '#facc15' });
  } else if (code === 'FR') {
    add('rect', { width: 6, height: 12, fill: '#1d4ed8' });
    add('rect', { x: 6, width: 6, height: 12, fill: '#f8fafc' });
    add('rect', { x: 12, width: 6, height: 12, fill: '#dc2626' });
  } else if (code === 'NL') {
    add('rect', { width: 18, height: 4, fill: '#dc2626' });
    add('rect', { y: 4, width: 18, height: 4, fill: '#f8fafc' });
    add('rect', { y: 8, width: 18, height: 4, fill: '#1d4ed8' });
  } else if (code === 'BE') {
    add('rect', { width: 6, height: 12, fill: '#111827' });
    add('rect', { x: 6, width: 6, height: 12, fill: '#facc15' });
    add('rect', { x: 12, width: 6, height: 12, fill: '#dc2626' });
  } else if (code === 'JP') {
    add('rect', { width: 18, height: 12, fill: '#f8fafc' });
    add('circle', { cx: 9, cy: 6, r: 3.3, fill: '#dc2626' });
  } else if (code === 'SG') {
    add('rect', { width: 18, height: 6, fill: '#dc2626' });
    add('rect', { y: 6, width: 18, height: 6, fill: '#f8fafc' });
    add('circle', { cx: 4.5, cy: 3, r: 1.8, fill: '#f8fafc' });
    add('circle', { cx: 5.2, cy: 3, r: 1.5, fill: '#dc2626' });
  } else if (code === 'TW') {
    add('rect', { width: 18, height: 12, fill: '#dc2626' });
    add('rect', { width: 8.5, height: 6.2, fill: '#1e3a8a' });
    add('circle', { cx: 4.25, cy: 3.1, r: 1.7, fill: '#f8fafc' });
  } else if (code === 'BR') {
    add('rect', { width: 18, height: 12, fill: '#15803d' });
    add('polygon', { points: '9,1.6 16,6 9,10.4 2,6', fill: '#facc15' });
    add('circle', { cx: 9, cy: 6, r: 2.3, fill: '#1d4ed8' });
  } else if (code === 'IN') {
    add('rect', { width: 18, height: 4, fill: '#f97316' });
    add('rect', { y: 4, width: 18, height: 4, fill: '#f8fafc' });
    add('rect', { y: 8, width: 18, height: 4, fill: '#16a34a' });
    add('circle', { cx: 9, cy: 6, r: 1.3, fill: 'none', stroke: '#1d4ed8', 'stroke-width': 0.8 });
  } else if (code === 'BD') {
    add('rect', { width: 18, height: 12, fill: '#065f46' });
    add('circle', { cx: 8, cy: 6, r: 3.1, fill: '#dc2626' });
  } else if (code === 'AU') {
    add('rect', { width: 18, height: 12, fill: '#1e3a8a' });
    add('rect', { width: 7.5, height: 5.5, fill: '#1d4ed8' });
    add('path', { d: 'M3.75 0v5.5M0 2.75h7.5', stroke: '#f8fafc', 'stroke-width': 1.4 });
    add('path', { d: 'M3.75 0v5.5M0 2.75h7.5', stroke: '#dc2626', 'stroke-width': 0.7 });
    for (const [cx, cy] of [[13, 3.2], [14.6, 5.5], [12.5, 7.2], [13.5, 9.6]]) add('circle', { cx, cy, r: 0.65, fill: '#f8fafc' });
  } else if (code === 'CH') {
    add('rect', { width: 18, height: 12, fill: '#dc2626' });
    add('path', { d: 'M9 2.5v7M5.5 6h7', stroke: '#f8fafc', 'stroke-width': 2.2 });
  } else if (code === 'SE') {
    add('rect', { width: 18, height: 12, fill: '#1d4ed8' });
    add('path', { d: 'M6 0v12M0 6h18', stroke: '#facc15', 'stroke-width': 2.2 });
  } else if (code === 'FI') {
    add('rect', { width: 18, height: 12, fill: '#f8fafc' });
    add('path', { d: 'M6 0v12M0 6h18', stroke: '#1d4ed8', 'stroke-width': 2.2 });
  } else if (code === 'IE') {
    add('rect', { width: 6, height: 12, fill: '#16a34a' });
    add('rect', { x: 6, width: 6, height: 12, fill: '#f8fafc' });
    add('rect', { x: 12, width: 6, height: 12, fill: '#f97316' });
  } else if (code === 'IT') {
    add('rect', { width: 6, height: 12, fill: '#16a34a' });
    add('rect', { x: 6, width: 6, height: 12, fill: '#f8fafc' });
    add('rect', { x: 12, width: 6, height: 12, fill: '#dc2626' });
  } else if (code === 'KR') {
    add('rect', { width: 18, height: 12, fill: '#f8fafc' });
    add('circle', { cx: 9, cy: 6, r: 2.7, fill: '#dc2626' });
    add('path', { d: 'M6.3 6a2.7 2.7 0 0 0 5.4 0z', fill: '#1d4ed8' });
  } else if (code === 'PL') {
    add('rect', { width: 18, height: 6, fill: '#f8fafc' });
    add('rect', { y: 6, width: 18, height: 6, fill: '#dc2626' });
  } else {
    // Crisp dark badge with ISO-2 code for any other country
    add('rect', { width: 18, height: 12, fill: '#0f172a' });
    const txt = svgNode('text', {
      x: 9,
      y: 8.6,
      'text-anchor': 'middle',
      fill: '#94a3b8',
      'font-size': 7,
      'font-weight': 700,
      'font-family': '"Google Sans Code", ui-monospace, monospace',
    });
    txt.textContent = code;
    svg.appendChild(txt);
  }
  return svg;
}

export function createStateFlagSvg(stateCodeRaw) {
  const code = String(stateCodeRaw || '').trim().toUpperCase();
  if (!code || !STATE_CODE_NAMES[code]) return null;
  const svg = makeFlagSvg(`US State: ${STATE_CODE_NAMES[code]} (${code})`);
  const add = (tag, attrs) => svg.appendChild(svgNode(tag, attrs));

  if (code === 'IA') {
    // Iowa: Blue / White (wider center) / Red vertical triband + eagle/gold banner & crimson motto
    add('rect', { width: 5, height: 12, fill: '#1d4ed8' });
    add('rect', { x: 5, width: 8, height: 12, fill: '#f8fafc' });
    add('rect', { x: 13, width: 5, height: 12, fill: '#dc2626' });
    add('path', { d: 'M6.4 5.4L9 3.6l2.6 1.8-1.4.4-1.2 1.1-1.2-1.1z', fill: '#78350f' });
    add('path', { d: 'M6.2 7.3h5.6', stroke: '#2563eb', 'stroke-width': 1 });
    add('path', { d: 'M6.8 9.2h4.4', stroke: '#dc2626', 'stroke-width': 1.2 });
  } else if (code === 'WA') {
    // Washington: deep evergreen field + gold circular state seal
    add('rect', { width: 18, height: 12, fill: '#047857' });
    add('circle', { cx: 9, cy: 6, r: 3.1, fill: '#facc15', stroke: '#fef08a', 'stroke-width': 0.5 });
    add('circle', { cx: 9, cy: 6, r: 1.9, fill: '#0284c7' });
  } else if (code === 'OR') {
    // Oregon: navy blue field + gold emblem
    add('rect', { width: 18, height: 12, fill: '#1e3a8a' });
    add('rect', { x: 6.2, y: 3.6, width: 5.6, height: 4.8, rx: 1.6, fill: 'none', stroke: '#facc15', 'stroke-width': 1.1 });
    add('circle', { cx: 9, cy: 6, r: 1.2, fill: '#facc15' });
  } else if (code === 'CA') {
    // California: white field, red star, brown bear, crimson bottom bar
    add('rect', { width: 18, height: 12, fill: '#f8fafc' });
    add('rect', { y: 9.6, width: 18, height: 2.4, fill: '#dc2626' });
    add('circle', { cx: 3.2, cy: 2.8, r: 1.2, fill: '#dc2626' });
    add('rect', { x: 6.4, y: 5.2, width: 5.8, height: 2.9, rx: 1.1, fill: '#78350f' });
    add('rect', { x: 6, y: 8.1, width: 6.6, height: 0.9, fill: '#16a34a' });
  } else if (code === 'TX') {
    // Texas: blue hoist + lone white star + white/red horizontal stripes
    add('rect', { width: 18, height: 6, fill: '#f8fafc' });
    add('rect', { y: 6, width: 18, height: 6, fill: '#dc2626' });
    add('rect', { width: 6.2, height: 12, fill: '#1e3a8a' });
    add('polygon', { points: '3.1,3.3 3.8,5.2 5.7,5.2 4.1,6.4 4.7,8.3 3.1,7.1 1.5,8.3 2.1,6.4 .5,5.2 2.4,5.2', fill: '#f8fafc' });
  } else if (code === 'SC') {
    // South Carolina: indigo field + white crescent & palmetto
    add('rect', { width: 18, height: 12, fill: '#1e3a8a' });
    add('circle', { cx: 4, cy: 3.2, r: 1.6, fill: '#f8fafc' });
    add('circle', { cx: 4.8, cy: 2.8, r: 1.3, fill: '#1e3a8a' });
    add('path', { d: 'M10 10.2V5.4M10 5.4l-2.4-1.2M10 5.4l2.4-1.2M10 5.4l-2 1.2M10 5.4l2 1.2', stroke: '#f8fafc', 'stroke-width': 1 });
  } else if (code === 'VA' || code === 'NV' || code === 'NY' || code === 'UT' || code === 'PA') {
    add('rect', { width: 18, height: 12, fill: '#1e3a8a' });
    add('circle', { cx: code === 'NV' ? 4.4 : 9, cy: code === 'NV' ? 3.8 : 6, r: code === 'NV' ? 2.1 : 2.8, fill: 'none', stroke: '#facc15', 'stroke-width': 1.1 });
    add('circle', { cx: code === 'NV' ? 4.4 : 9, cy: code === 'NV' ? 3.8 : 6, r: 1.1, fill: '#f8fafc' });
  } else if (code === 'NJ') {
    // New Jersey: buff gold field + state coat of arms
    add('rect', { width: 18, height: 12, fill: '#eab308' });
    add('rect', { x: 6.8, y: 3.4, width: 4.4, height: 5.2, rx: 1.4, fill: '#1e3a8a', stroke: '#fef9c3', 'stroke-width': 0.7 });
  } else if (code === 'NC') {
    // North Carolina: blue union hoist + red/white horizontal bars + white star
    add('rect', { width: 18, height: 6, fill: '#dc2626' });
    add('rect', { y: 6, width: 18, height: 6, fill: '#f8fafc' });
    add('rect', { width: 6, height: 12, fill: '#1e3a8a' });
    add('circle', { cx: 3, cy: 6, r: 1.4, fill: '#f8fafc' });
  } else if (code === 'FL') {
    // Florida: white field, crimson saltire + gold state seal
    add('rect', { width: 18, height: 12, fill: '#f8fafc' });
    add('path', { d: 'M0 0l18 12M18 0L0 12', stroke: '#dc2626', 'stroke-width': 2.1 });
    add('circle', { cx: 9, cy: 6, r: 2.2, fill: '#facc15', stroke: '#15803d', 'stroke-width': 0.7 });
  } else if (code === 'CO') {
    // Colorado: blue/white/blue stripes + red C + gold sun
    add('rect', { width: 18, height: 12, fill: '#1d4ed8' });
    add('rect', { y: 4, width: 18, height: 4, fill: '#f8fafc' });
    add('circle', { cx: 6.5, cy: 6, r: 3.1, fill: '#dc2626' });
    add('circle', { cx: 6.5, cy: 6, r: 1.6, fill: '#facc15' });
  } else if (code === 'AZ') {
    // Arizona: bottom navy, top red/gold rays, central copper star
    add('rect', { width: 18, height: 6, fill: '#facc15' });
    add('path', { d: 'M9 6L0 0h4L9 6L9 0h3L9 6l9-6v3L9 6z', fill: '#dc2626' });
    add('rect', { y: 6, width: 18, height: 6, fill: '#1e3a8a' });
    add('circle', { cx: 9, cy: 6, r: 2.1, fill: '#c2410c' });
  } else if (code === 'MA') {
    // Massachusetts: white field + navy shield & gold star
    add('rect', { width: 18, height: 12, fill: '#f8fafc' });
    add('rect', { x: 6.6, y: 3, width: 4.8, height: 6, rx: 1.5, fill: '#1e3a8a' });
    add('circle', { cx: 9, cy: 5.6, r: 1.1, fill: '#facc15' });
  } else if (code === 'OH') {
    add('rect', { width: 18, height: 12, fill: '#dc2626' });
    add('rect', { y: 2.4, width: 18, height: 2.4, fill: '#f8fafc' });
    add('rect', { y: 7.2, width: 18, height: 2.4, fill: '#f8fafc' });
    add('polygon', { points: '0,0 9.5,6 0,12', fill: '#1e3a8a' });
    add('circle', { cx: 3.4, cy: 6, r: 1.7, fill: '#dc2626', stroke: '#f8fafc', 'stroke-width': 0.8 });
  } else if (code === 'GA') {
    add('rect', { width: 18, height: 4, fill: '#dc2626' });
    add('rect', { y: 4, width: 18, height: 4, fill: '#f8fafc' });
    add('rect', { y: 8, width: 18, height: 4, fill: '#dc2626' });
    add('rect', { width: 7.2, height: 8, fill: '#1e3a8a' });
    add('circle', { cx: 3.6, cy: 4, r: 1.7, fill: 'none', stroke: '#facc15', 'stroke-width': 0.9 });
  } else {
    // Illinois / clean white state banner with seal
    add('rect', { width: 18, height: 12, fill: '#f8fafc' });
    add('circle', { cx: 9, cy: 5.5, r: 2.6, fill: '#facc15', stroke: '#1e3a8a', 'stroke-width': 0.8 });
    add('rect', { x: 5.5, y: 9.2, width: 7, height: 1.2, fill: '#1e3a8a' });
  }
  return svg;
}

export function createGeoFlagPair(info = {}) {
  const geo = resolveZoneGeoMeta(info);
  const wrap = document.createElement('span');
  wrap.className = 'tel-flags';
  const stSvg = geo.state ? createStateFlagSvg(geo.state) : null;
  const coSvg = geo.country ? createCountryFlagSvg(geo.country) : null;
  if (stSvg) wrap.appendChild(stSvg);
  if (coSvg) wrap.appendChild(coSvg);
  if (!stSvg && !coSvg) return null;
  wrap.title = [geo.stateName, geo.country].filter(Boolean).join(', ');
  return wrap;
}

export function iconForFormFactor(form, isAgent, isBot) {
  if (isAgent) return 'agent';
  if (isBot) return 'bot';
  const f = String(form || '').toLowerCase();
  if (f.includes('phone') || f === 'mobile') return 'phone';
  if (f.includes('tablet')) return 'tablet';
  if (f.includes('mcp') || f.includes('agent')) return 'agent';
  return 'desktop';
}

export function iconForOs(osRaw, isAgent) {
  if (isAgent) return 'agent';
  const s = String(osRaw || '').toLowerCase();
  if (s.includes('win')) return 'windows';
  if (s.includes('mac') || s.includes('ios') || s.includes('apple')) return 'macos';
  if (s.includes('android')) return 'android';
  if (s.includes('linux') || s.includes('ubuntu') || s.includes('debian')) return 'linux';
  return 'os';
}

// Official Google Colab interlocking golden/amber <CO> twin-loop emblem (pure DOM SVG, zero external assets)
export function createColabLogoSvg(cls = 'colab-logo-svg') {
  const svg = svgNode('svg', {
    class: cls,
    viewBox: '0 0 24 14',
    width: 18,
    height: 10.5,
    'aria-hidden': 'true',
  });
  const base = { fill: 'none', 'stroke-width': 2.55, 'stroke-linecap': 'round' };
  // Left open C loop (gold top, amber-orange bottom)
  svg.appendChild(svgNode('path', { ...base, d: 'M3.3 7 A4.4 4.4 0 0 1 10.81 3.89', stroke: '#f9ab00' }));
  svg.appendChild(svgNode('path', { ...base, d: 'M3.3 7 A4.4 4.4 0 0 0 10.81 10.11', stroke: '#e8710a' }));
  // Right interlocking O loop (gold lower-left, amber-orange upper-right)
  svg.appendChild(svgNode('path', { ...base, d: 'M13.19 3.89 A4.4 4.4 0 0 0 19.41 10.11', stroke: '#f9ab00' }));
  svg.appendChild(svgNode('path', { ...base, d: 'M13.19 3.89 A4.4 4.4 0 0 1 19.41 10.11', stroke: '#e8710a' }));
  return svg;
}

// Lenovo Legion iconic segmented "O" circle emblem (3 beveled ring arcs split by 120-deg Y channels + cyan core)
export function createLegionLogoSvg(cls = 'legion-logo-svg') {
  const svg = iconSvg(cls);
  const arc = { fill: 'none', 'stroke-width': 2.35, 'stroke-linecap': 'butt' };
  svg.appendChild(svgNode('path', { ...arc, d: 'M3.99 4.39 A5.4 5.4 0 0 1 12.01 4.39', stroke: '#38e8ff' }));
  svg.appendChild(svgNode('path', { ...arc, d: 'M13.14 6.33 A5.4 5.4 0 0 1 9.12 13.28', stroke: '#e2e8f0' }));
  svg.appendChild(svgNode('path', { ...arc, d: 'M6.88 13.28 A5.4 5.4 0 0 1 2.86 6.33', stroke: '#e2e8f0' }));
  svg.appendChild(svgNode('circle', { cx: 8, cy: 8, r: 1.5, fill: '#38e8ff' }));
  return svg;
}

// Classic Apple silhouette logo for MacBook / Apple Silicon hosts (pure DOM SVG, zero external assets)
export function createAppleLogoSvg(cls = 'apple-logo-svg') {
  const svg = iconSvg(cls);
  svg.appendChild(svgNode('path', {
    d: 'M10.45 3.6c.55-.68.92-1.6.82-2.55-.8.04-1.78.54-2.34 1.2-.5.58-.95 1.53-.83 2.45.9.07 1.8-.44 2.35-1.1z',
    fill: '#e2e8f0',
  }));
  svg.appendChild(svgNode('path', {
    d: 'M12.95 8.55c-.02-1.56 1.27-2.32 1.33-2.36-.73-1.06-1.86-1.2-2.26-1.22-.95-.1-1.87.57-2.35.57-.49 0-1.23-.56-2.03-.54-1.04.02-2.01.61-2.54 1.55-1.09 1.89-.28 4.68.78 6.21.52.75 1.14 1.59 1.95 1.56.78-.03 1.08-.5 2.02-.5.94 0 1.21.5 2.03.48.84-.01 1.37-.76 1.88-1.51.6-.87.84-1.72.86-1.76-.02-.01-1.65-.64-1.67-2.48z',
    fill: '#e2e8f0',
  }));
  return svg;
}

export function resolveMachineBrand(host = {}) {
  const h = host || {};
  const prov = String(h.provider || '').toLowerCase();
  const tier = String(h.runtime_tier || '').toLowerCase();
  const mt = String(h.machine_type || '').toLowerCase();
  const cpu = String(h.cpu_model || '').toLowerCase();
  const distro = String(h.distro || '').toLowerCase();
  const acc = String(h.accelerator || '').toLowerCase();
  const rid = String(h.run_id || '').toLowerCase();
  const all = `${prov} ${tier} ${mt} ${cpu} ${distro} ${acc}`;
  const isLocal = /\blocal\b|workstation/i.test(`${prov} ${tier} ${mt}`) || rid.startsWith('local-');
  if (/\blegion\b/.test(all) || (isLocal && /win(?:dows)?|local-win/.test(all) && /laptop|275hx|rtx\s*5090/.test(all))) {
    return 'legion';
  }
  if (/macbook|apple|macos|darwin|local-mac/.test(all)) {
    return 'apple';
  }
  if (!isLocal && (/colab/.test(all) || rid.startsWith('colab-') || !prov)) {
    return 'colab';
  }
  return '';
}

export function createMachineBrandLogoSvg(brand, cls = '') {
  if (brand === 'colab') return createColabLogoSvg(cls || 'colab-logo-svg');
  if (brand === 'legion') return createLegionLogoSvg(cls || 'legion-logo-svg');
  if (brand === 'apple') return createAppleLogoSvg(cls || 'apple-logo-svg');
  return null;
}

const GEMINI_PALETTES = {
  neon: ['#38e8ff', '#c084fc', '#f0f9ff'],
  pro: ['#60a5fa', '#a78bfa', '#eff6ff'],
  flash: ['#fbbf24', '#38bdf8', '#fef9c3'],
  carbon: ['#a78bfa', '#38bdf8', '#f3e8ff'],
  hydrogen: ['#34d399', '#38e8ff', '#ecfdf5'],
};

// Iconic cute Gemini 4-point sparkle + twin mini-sparkle logo (pure DOM SVG, zero <defs> ID collisions)
export function createGeminiLogoSvg(variant = 'neon', cls = 'ev-mdl-svg') {
  const [primary, accent, core] = GEMINI_PALETTES[variant] || GEMINI_PALETTES.neon;
  const svg = iconSvg(`${cls} is-gemini is-gem-${variant}`);
  svg.appendChild(svgNode('path', {
    d: 'M7.1 1.4 C7.75 5.4 9.8 7.45 13.8 8.1 C9.8 8.75 7.75 10.8 7.1 14.8 C6.45 10.8 4.4 8.75 0.4 8.1 C4.4 7.45 6.45 5.4 7.1 1.4 Z',
    fill: primary,
  }));
  svg.appendChild(svgNode('path', {
    d: 'M7.1 5.3 C7.35 6.95 8.25 7.85 9.9 8.1 C8.25 8.35 7.35 9.25 7.1 10.9 C6.85 9.25 5.95 8.35 4.3 8.1 C5.95 7.85 6.85 6.95 7.1 5.3 Z',
    fill: core,
    opacity: 0.48,
  }));
  svg.appendChild(svgNode('path', {
    d: 'M13.1 0.8 C13.34 2.18 13.92 2.76 15.3 3.0 C13.92 3.24 13.34 3.82 13.1 5.2 C12.86 3.82 12.28 3.24 10.9 3.0 C12.28 2.76 12.86 2.18 13.1 0.8 Z',
    fill: accent,
  }));
  return svg;
}

// Cute Antigravity soaring floating-A delta arch cradling a hovering Gemini micro-star
export function createAntigravityLogoSvg(cls = 'ev-mdl-svg') {
  const svg = iconSvg(`${cls} is-agy`);
  svg.appendChild(svgNode('path', {
    d: 'M2.9 13.1 C4.6 8.2 6.3 3.8 8 2.3 C9.7 3.8 11.4 8.2 13.1 13.1',
    fill: 'none',
    stroke: '#38bdf8',
    'stroke-width': 1.85,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  }));
  svg.appendChild(svgNode('path', {
    d: 'M4.9 10.4 Q8 8.3 11.1 10.4',
    fill: 'none',
    stroke: '#a78bfa',
    'stroke-width': 1.45,
    'stroke-linecap': 'round',
  }));
  svg.appendChild(svgNode('path', {
    d: 'M8 4.4 C8.2 5.5 8.7 6.0 9.8 6.2 C8.7 6.4 8.2 6.9 8 8.0 C7.8 6.9 7.3 6.4 6.2 6.2 C7.3 6.0 7.8 5.5 8 4.4 Z',
    fill: '#e0f2fe',
  }));
  return svg;
}

// Claude hand-drawn 11-ray clay burst with a warm core (original drawing, pure DOM SVG)
export function createClaudeLogoSvg(cls = 'ev-mdl-svg') {
  const svg = iconSvg(`${cls} is-claude`);
  svg.appendChild(svgNode('path', {
    d: 'M8 6.9 L8 1.1 M8.63 7.1 L11.47 2.99 M8.98 7.49 L13.94 4.9 M9.08 8.21 L13.89 9.16 M8.84 8.71 L13.22 12.36 M8.27 9.07 L9.56 14.1 M7.73 9.07 L6.36 14.39 M7.13 8.68 L3.27 11.69 M6.91 8.16 L1.17 8.98 M6.98 7.6 L2.23 5.72 M7.44 7.05 L4.68 2.41',
    fill: 'none',
    stroke: '#d97757',
    'stroke-width': 1.5,
    'stroke-linecap': 'round',
  }));
  svg.appendChild(svgNode('circle', { cx: 8, cy: 8, r: 1.9, fill: '#f0a98c' }));
  return svg;
}

export function resolveActorLogoSpec(model) {
  const s = String(model || '').trim();
  if (!s) return null;
  if (/^antigravity$/i.test(s)) {
    return { kind: 'antigravity', variant: 'agy', label: 'Antigravity' };
  }
  // Model names only: visitor agents (Claude-User, ClaudeBot, Claude-SearchBot) also arrive here via telemetry rows
  if (/^claude(?:$|\s*\(|[\s-]+(?:opus|sonnet|haiku|fable)\b)/i.test(s)) {
    return { kind: 'claude', variant: 'claude', label: s };
  }
  if (/^gemini(?:[\s-]|$)/i.test(s)) {
    const low = s.toLowerCase();
    const variant = low.includes('neon')
      ? 'neon'
      : low.includes('flash')
        ? 'flash'
        : low.includes('carbon')
          ? 'carbon'
          : low.includes('hydrogen')
            ? 'hydrogen'
            : 'pro';
    return { kind: 'gemini', variant, label: s };
  }
  if (/^colab\b/i.test(s)) {
    return { kind: 'colab', variant: 'colab', label: s };
  }
  return null;
}
