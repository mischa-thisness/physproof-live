export const BUILD_WIRE_ENVELOPE_SAMPLES = 600;
export const BUILD_WIRE_RAW_TAIL = 120;

/**
 * Peak-preserving wire downsampler for long-running (>720-sample) build runs.
 * Zero data is ever deleted from DO SQLite or R2 archives; this bounds WS/JSON wire snapshots
 * strictly below Cloudflare's 1 MiB WebSocket frame & 2 MiB DO SQLite cell ceilings.
 */
export function downsampleBuildSamplesForWire<
  T extends {
    cpu_pct: number;
    ram_used_gb?: number;
    disk_r_mbs?: number;
    disk_w_mbs?: number;
    net_rx_mbs?: number;
    net_tx_mbs?: number;
    gpu_pct?: number;
  }
>(
  samples: T[],
  maxEnvelope = BUILD_WIRE_ENVELOPE_SAMPLES,
  rawTail = BUILD_WIRE_RAW_TAIL
): { samples: T[]; total: number; downsampled: boolean } {
  const total = samples.length;
  const maxKeep = Math.max(8, maxEnvelope + rawTail);
  if (total <= maxKeep) return { samples, total, downsampled: false };
  const tailStart = Math.max(1, total - rawTail);
  const headCount = tailStart - 1;
  const buckets = Math.max(1, maxEnvelope - 1);
  const scoreOf = (s: T): number =>
    (s.cpu_pct || 0) +
    (s.ram_used_gb || 0) * 2 +
    (s.disk_r_mbs || 0) +
    (s.disk_w_mbs || 0) +
    (s.net_rx_mbs || 0) +
    (s.net_tx_mbs || 0) +
    (s.gpu_pct || 0);
  const out: T[] = [samples[0]];
  for (let b = 0; b < buckets; b++) {
    const lo = 1 + Math.floor((b * headCount) / buckets);
    const hi = 1 + Math.floor(((b + 1) * headCount) / buckets);
    if (lo >= tailStart) break;
    const end = Math.min(tailStart, Math.max(lo + 1, hi));
    let best = samples[lo];
    let bestScore = scoreOf(best);
    for (let i = lo + 1; i < end; i++) {
      const s = samples[i];
      const sc = scoreOf(s);
      if (sc > bestScore) {
        best = s;
        bestScore = sc;
      }
    }
    out.push(best);
  }
  for (let i = tailStart; i < total; i++) out.push(samples[i]);
  return { samples: out, total, downsampled: true };
}
