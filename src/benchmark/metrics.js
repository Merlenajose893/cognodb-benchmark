/**
 * Statistical metrics engine for benchmark measurements.
 */

/**
 * Calculate a specific percentile from a sorted array.
 * Uses linear interpolation for values between indices.
 */
export function calculatePercentile(sortedValues, percentile) {
  if (sortedValues.length === 0) return 0;
  if (sortedValues.length === 1) return sortedValues[0];

  const index = (percentile / 100) * (sortedValues.length - 1);
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  const fraction = index - lower;

  if (lower === upper) return sortedValues[lower];
  return sortedValues[lower] + fraction * (sortedValues[upper] - sortedValues[lower]);
}

/**
 * Compute full statistics from an array of raw latency measurements.
 *
 * @param {number[]} measurements — Raw durations in ms
 * @returns {{ count, min, max, mean, stddev, p50, p95, p99 }}
 */
export function computeMetrics(measurements) {
  if (!measurements || measurements.length === 0) {
    return { count: 0, min: 0, max: 0, mean: 0, stddev: 0, p50: 0, p95: 0, p99: 0 };
  }

  const sorted = [...measurements].sort((a, b) => a - b);
  const count = sorted.length;
  const min = sorted[0];
  const max = sorted[count - 1];
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const mean = sum / count;

  const variance = sorted.reduce((acc, v) => acc + (v - mean) ** 2, 0) / count;
  const stddev = Math.sqrt(variance);

  return {
    count,
    min: round(min),
    max: round(max),
    mean: round(mean),
    stddev: round(stddev),
    p50: round(calculatePercentile(sorted, 50)),
    p95: round(calculatePercentile(sorted, 95)),
    p99: round(calculatePercentile(sorted, 99)),
  };
}

/**
 * Compute throughput metrics for loading operations.
 *
 * @param {number} itemCount — Number of items loaded
 * @param {number} durationMs — Total load time in ms
 * @returns {{ totalMs, itemsPerSec }}
 */
export function computeThroughput(itemCount, durationMs) {
  const itemsPerSec = durationMs > 0 ? (itemCount / durationMs) * 1000 : 0;
  return {
    totalMs: round(durationMs),
    itemsPerSec: round(itemsPerSec),
  };
}

/**
 * Compute QPS (queries per second) from a set of durations.
 *
 * @param {number[]} durations — Array of individual query durations in ms
 * @returns {number}
 */
export function computeQPS(durations) {
  if (durations.length === 0) return 0;
  const totalMs = durations.reduce((acc, v) => acc + v, 0);
  return round((durations.length / totalMs) * 1000);
}

function round(value, decimals = 3) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}
