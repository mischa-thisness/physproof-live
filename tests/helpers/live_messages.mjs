// What the live server sends, with invented values, for the browser tests of the views that get their figures from it.

// Noon tomorrow: no message is from the day before, and no released file is from the future.
const NOW = new Date().setHours(36, 0, 0, 0);
const minutesAgo = (m) => NOW - m * 60_000;

/** One value per group of visitors, under the names the server uses. */
const forGroups = (name, make) => Object.fromEntries(['', 'human_', 'agent_', 'bot_'].map((group, i) => [group + name, make(4 - i)]));
const totals = (n) => ({
  active_sessions: 13 * n,
  total_sessions: 1013 * n,
  total_events: 20117 * n,
  bot_sessions: 307 * n,
  agent_sessions: 211 * n,
  generic_bot_sessions: 97 * n,
  median_ttfb_ms: 21.5 * n,
  p95_ttfb_ms: 310.5 * n,
  median_boot_ms: 131.5 * n,
  p95_boot_ms: 1710.5 * n,
  median_wasm_us: 613 * n,
  http3_pct: 11 + n,
  webgpu_pct: 21 + n,
  high_hz_pct: 31 + n,
});
const LISTS = ['browsers', 'os', 'form_factors', 'gpus', 'colos', 'protocols', 'refresh_rates', 'actor_classes', 'agents', 'agent_kinds', 'mcp_tools'];
const breakdowns = (n) =>
  Object.fromEntries(LISTS.map((list, i) => [list, ['first', 'second', 'third'].map((label, j) => ({ label: `${label} of ${list}`, count: 1000 * n + 17 * i + j }))]));
const traffic = { ...forGroups('totals', totals), ...forGroups('breakdowns', breakdowns) };

const sessions = ['human', 'agent', 'bot'].map((actor_class, i) => ({
  sid: `s${i}`,
  first_seen: minutesAgo(15 * (i + 1)),
  last_seen: minutesAgo(i + 1),
  live: i === 0,
  actor_class,
  agent_name: actor_class === 'agent' ? 'Test agent' : '',
  path: '/',
  browser: 'Test browser',
  os: 'Test OS',
  cpu_arch: 'arm',
  form_factor: 'desktop',
  gpu_summary: 'Test GPU',
  colo: 'SEA',
  country: 'US',
  http_proto: 'HTTP/3',
  event_count: 71 + i,
  resize_count: 5 + i,
  vw: 1433 + i,
  vh: 877 + i,
  dpr: 1.25 + i,
  hz: 117 + i,
  ttfb_ms: 43 + i,
  cold_boot_ms: 167 + i,
  detail: {},
}));
const visits = ['boot', 'vitals', 'resize', 'agent_req', 'leave'].map((kind, i) => ({
  seq: 20117 - i, ts: minutesAgo(i + 1), kind, sid: `s${i % 3}`, browser: 'Test browser', colo: 'SEA', summary: 'Test event', vw: 1433, vh: 877, dpr: 1.25, hz: 117,
}));

const host = {
  provider: 'Test cloud',
  runtime_tier: 'CPU',
  compute_pool: 'U2',
  accelerator: 'None',
  cpu_model: 'Test CPU',
  cpu_arch: 'x86_64',
  distro: 'Test Linux',
  machine_type: 'test-machine',
  cu_per_hr: 0.37,
  cpu_cores: 6,
  cpu_threads: 12,
  cpu_mhz: 2345,
  ram_total_gb: 43.75,
  ram_avail_gb: 41.25,
  swap_total_gb: 3,
  disk_total_gb: 231.5,
  disk_free_gb: 217.5,
};
// A run that ended `m` minutes ago. It took 1,323 s, which is what withOtherFigures() makes of the 660 s below. The length
// of its list of modules, 3, is in the same way what becomes of 0. So the page may also work out both by itself.
const RUN_MINUTES = 1323 / 60;
const run = (run_id, status, m) => ({
  run_id,
  status,
  target: 'PhysProof.All',
  started_at: minutesAgo(m + RUN_MINUTES),
  updated_at: minutesAgo(m),
  finished_at: minutesAgo(m),
  tally: { built: 1207, built_warn: 183, cached: 2172, warn: 811, note: 709, hint: 1517 },
});
const inList = { ...host, elapsed_s: 660, cu_consumed: 0.0679, sample_count: 329, last_cpu_pct: 87.5, last_ram_used_gb: 19.25 };
const recent_runs = [{ ...run('run-a', 'completed', 2), ...inList, module_count: 0 }, { ...run('run-b', 'failed', 200), ...inList, module_count: 1409 }];
const build = {
  ...run('run-a', 'completed', 2),
  host,
  summary: { elapsed_s: 660, cu_consumed: 0.0679 },
  total_samples: 329,
  samples: [0, 1, 2, 3].map((i) => ({
    seq: i + 1,
    ts: minutesAgo(12 - i),
    cpu_pct: 41.5 + 7 * i,
    ram_used_gb: 11.25 + i,
    ram_total_gb: 43.75,
    disk_r_mbs: 2.5 + i,
    disk_w_mbs: 5.5 + i,
    net_rx_mbs: 7.5 + i,
    net_tx_mbs: 8.5 + i,
    load1: 4.75 + i,
  })),
  modules: ['PhysProof.Algebra.LieGroup.CompactSimple', 'PhysProof.Targets.YangMillsMassGap', 'PhysProof.All'].map((module, i) => ({
    id: i + 1,
    ts: minutesAgo(2 + RUN_MINUTES * (1 - i / 2)),
    module,
    phase: i ? 'build' : 'lean-profile',
    status: 'ok',
    elapsed_ms: 12_345 + 1111 * i,
    elab_ms: i ? 0 : 7654,
    kernel_ms: i ? 0 : 3210,
    heartbeats: i ? 0 : 98_765,
    axioms: i ? [] : ['propext'],
  })),
  recent_runs,
};

const room = {
  type: 'hello',
  session: { active: true, active_module: 'PhysProof.All', model: 'Test model', started_at: minutesAgo(15), updated_at: NOW, first_seq: 1, latest_seq: 3307, total_events: 3307, viewers: 23 },
  events: ['lean', 'status', 'step', 'tool'].map((kind, i) => ({ seq: 3307 - i, ts: minutesAgo(i + 1), kind, module: 'PhysProof.All', model: 'Test model', text: `Test line of kind ${kind}`, run_id: 'run-a' })),
  has_more_before: true,
};

/** The first message of each socket and the answers to requests. */
export const LIVE = {
  '?message=telemetry': { type: 'snapshot', ...traffic, sessions, events: visits, build, has_more_sessions: true, has_more_events: true },
  '?message=main': { ...room, build },
  '?message=lean-os': room,
  '?message=soc': room,
  '?message=lab': room,
  '?log=telemetry-summary': traffic,
  '?log=builds&room=main': { room: 'main', total_runs: 57, runs: recent_runs, latest: build },
  '?log=builds&room=main&run_id=run-a': { room: 'main', build },
  '?log=builds&room=main&run_id=run-b': { room: 'main', build: { ...build, ...run('run-b', 'failed', 200) } },
  '?log=archive': { manifests: { live_main: { chunks: [1, 2, 3].map((n) => ({ key: `chunk ${n}`, count: 503 * n, bytes: 1_234_567 * n })), rollups: [{ key: 'rollup' }] } } },
};

/**
 * Runs in the page before its own scripts: sockets that get their first message from the test server, or close if it
 * fails. With `window.__messagesLate`, the messages come after the answers to the requests of the page.
 */
function openFromServer() {
  window.WebSocket = class extends EventTarget {
    static CONNECTING = 0;
    static OPEN = 1;
    static CLOSED = 3;
    readyState = 0;
    constructor(url) {
      super();
      const { searchParams } = new URL(url);
      (window.__sockets ??= {})[searchParams.get('room') ?? searchParams.get('ch')] = this;
      this.open(searchParams.get('room') ?? searchParams.get('ch'));
    }
    async open(name) {
      const answer = await fetch(`/?message=${name}`).catch(() => ({}));
      this.readyState = answer.ok ? 1 : 3;
      this.dispatchEvent(new Event(answer.ok ? 'open' : 'close'));
      if (!answer.ok) return;
      const data = await answer.text();
      if (window.__messagesLate) await new Promise((resolve) => setTimeout(resolve, 800));
      this.dispatchEvent(new MessageEvent('message', { data }));
      (window.__received ??= new Set()).add(name);
    }
    send() {}
    close() {}
  };
}
export const FAKE_SOCKETS = `(${openFromServer})()`;

/** Runs in the page before its own scripts: its clock starts at `now`, so "2m ago" is the same on every page. */
function startClock(now) {
  const RealDate = Date;
  window.Date = class extends RealDate {
    constructor(...args) {
      super(...(args.length ? args : [window.Date.now()]));
    }
    static now() {
      return now + Math.floor(performance.now());
    }
  };
}
export const SAME_CLOCK = `(${startClock})(${NOW})`;
