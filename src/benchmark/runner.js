/**
 * Benchmark runner — orchestrates the full benchmark flow for a single database.
 */

import fs from "fs";
import path from "path";
import { parse } from "csv-parse/sync";
import { timeExecution, runTimed } from "./timer.js";
import { computeMetrics, computeThroughput, computeQPS } from "./metrics.js";
import { BENCHMARK, DATASET, RESULTS } from "../config/index.js";

/**
 * Load the processed dataset from CSV files.
 */
export function loadDataset() {
  const nodesRaw = fs.readFileSync(DATASET.PROCESSED_NODES, "utf-8");
  const edgesRaw = fs.readFileSync(DATASET.PROCESSED_EDGES, "utf-8");

  const nodes = parse(nodesRaw, { columns: true, skip_empty_lines: true }).map((row) => ({
    id: parseInt(row.id, 10),
    name: row.name,
    country: row.country,
    age: parseInt(row.age, 10),
  }));

  const edges = parse(edgesRaw, { columns: true, skip_empty_lines: true }).map((row) => ({
    source: parseInt(row.source, 10),
    target: parseInt(row.target, 10),
  }));

  return { nodes, edges };
}

/**
 * Pick N deterministic random node IDs from the dataset for fair comparison.
 */
export function pickSampleNodeIds(nodes, count) {
  const step = Math.floor(nodes.length / count);
  const ids = [];
  for (let i = 0; i < count && i * step < nodes.length; i++) {
    ids.push(nodes[i * step].id);
  }
  return ids;
}

/**
 * Run the complete benchmark suite for one database adapter.
 *
 * @param {import('../databases/base-adapter.js').GraphDatabaseAdapter} adapter
 * @param {{ nodes: object[], edges: object[] }} dataset
 * @returns {Promise<object>} Full results object
 */
export async function runBenchmark(adapter, dataset) {
  const { nodes, edges } = dataset;
  const dbName = adapter.name;
  const results = { database: dbName, timestamp: new Date().toISOString(), workloads: {} };

  console.log(`\n${"═".repeat(60)}`);
  console.log(`  BENCHMARK: ${dbName}`);
  console.log(`${"═".repeat(60)}\n`);

  // ─── 1. Connect ──────────────────────────────────────────────
  console.log(`[${dbName}] Connecting...`);
  await adapter.connect();
  console.log(`[${dbName}] ✅ Connected\n`);

  // ─── 2. Clear ────────────────────────────────────────────────
  console.log(`[${dbName}] Clearing existing data...`);
  await adapter.clear();
  console.log(`[${dbName}] ✅ Cleared\n`);

  // ─── 3. Loading workload ─────────────────────────────────────
  console.log(`[${dbName}] Loading ${nodes.length} nodes...`);
  const { durationMs: nodeLoadMs } = await timeExecution(() =>
    adapter.loadNodes(nodes, BENCHMARK.LOAD_BATCH_SIZE)
  );
  console.log(`[${dbName}] ✅ Nodes loaded in ${(nodeLoadMs / 1000).toFixed(1)}s`);

  console.log(`[${dbName}] Loading ${edges.length} edges...`);
  const { durationMs: edgeLoadMs } = await timeExecution(() =>
    adapter.loadEdges(edges, BENCHMARK.LOAD_BATCH_SIZE)
  );
  console.log(`[${dbName}] ✅ Edges loaded in ${(edgeLoadMs / 1000).toFixed(1)}s`);

  const totalLoadMs = nodeLoadMs + edgeLoadMs;
  results.workloads.loading = {
    nodes: computeThroughput(nodes.length, nodeLoadMs),
    edges: computeThroughput(edges.length, edgeLoadMs),
    total: {
      totalMs: Math.round(totalLoadMs),
      nodesPerSec: Math.round((nodes.length / totalLoadMs) * 1000),
      edgesPerSec: Math.round((edges.length / totalLoadMs) * 1000),
    },
  };

  // ─── 4. Create indexes ───────────────────────────────────────
  console.log(`[${dbName}] Creating indexes...`);
  await adapter.createIndexes();
  results.indexConfig = adapter.getIndexConfig();
  console.log(`[${dbName}] ✅ Indexes: ${results.indexConfig.join(", ")}\n`);

  // ─── 5. Select sample node IDs ───────────────────────────────
  const sampleIds = pickSampleNodeIds(nodes, BENCHMARK.TRAVERSAL_SAMPLE_SIZE);
  const sampleCountries = ["India", "USA", "Germany", "UK"];

  // ─── 6. Warm-up ──────────────────────────────────────────────
  console.log(`[${dbName}] Warming up (${BENCHMARK.WARMUP_ITERATIONS} iterations)...`);
  for (let i = 0; i < BENCHMARK.WARMUP_ITERATIONS; i++) {
    await adapter.pointLookup(sampleIds[0]);
  }
  console.log(`[${dbName}] ✅ Warm-up complete\n`);

  // ─── 7. Point Lookup ─────────────────────────────────────────
  console.log(`[${dbName}] Running point-lookup (${BENCHMARK.MEASURED_ITERATIONS} iterations)...`);
  const pointLookupDurations = [];
  for (let i = 0; i < BENCHMARK.MEASURED_ITERATIONS; i++) {
    const id = sampleIds[i % sampleIds.length];
    const { durationMs } = await timeExecution(() => adapter.pointLookup(id));
    pointLookupDurations.push(durationMs);
  }
  results.workloads.pointLookup = computeMetrics(pointLookupDurations);
  console.log(`[${dbName}] ✅ Point lookup — p50: ${results.workloads.pointLookup.p50}ms, p95: ${results.workloads.pointLookup.p95}ms\n`);

  // ─── 8. Filtered Lookup ──────────────────────────────────────
  console.log(`[${dbName}] Running filtered-lookup (${BENCHMARK.MEASURED_ITERATIONS} iterations)...`);
  const filteredDurations = [];
  for (let i = 0; i < BENCHMARK.MEASURED_ITERATIONS; i++) {
    const country = sampleCountries[i % sampleCountries.length];
    const { durationMs } = await timeExecution(() => adapter.filteredLookup(country));
    filteredDurations.push(durationMs);
  }
  results.workloads.filteredLookup = computeMetrics(filteredDurations);
  console.log(`[${dbName}] ✅ Filtered lookup — p50: ${results.workloads.filteredLookup.p50}ms, p95: ${results.workloads.filteredLookup.p95}ms\n`);

  // ─── 9. Traversal (1-hop, 2-hop, 3-hop) ─────────────────────
  results.workloads.traversal = {};
  for (const hops of BENCHMARK.TRAVERSAL_HOPS) {
    console.log(`[${dbName}] Running ${hops}-hop traversal (${BENCHMARK.MEASURED_ITERATIONS} iterations)...`);
    const travDurations = [];
    for (let i = 0; i < BENCHMARK.MEASURED_ITERATIONS; i++) {
      const startId = sampleIds[i % sampleIds.length];
      const { durationMs } = await timeExecution(() => adapter.traversal(startId, hops));
      travDurations.push(durationMs);
    }
    results.workloads.traversal[`${hops}hop`] = computeMetrics(travDurations);
    console.log(`[${dbName}] ✅ ${hops}-hop — p50: ${results.workloads.traversal[`${hops}hop`].p50}ms, p95: ${results.workloads.traversal[`${hops}hop`].p95}ms`);
  }
  console.log();

  // ─── 10. Aggregation ─────────────────────────────────────────
  console.log(`[${dbName}] Running aggregation (${BENCHMARK.MEASURED_ITERATIONS} iterations)...`);
  const aggDurations = [];
  for (let i = 0; i < BENCHMARK.MEASURED_ITERATIONS; i++) {
    const { durationMs } = await timeExecution(() => adapter.aggregateByCountry());
    aggDurations.push(durationMs);
  }
  results.workloads.aggregation = computeMetrics(aggDurations);
  console.log(`[${dbName}] ✅ Aggregation — p50: ${results.workloads.aggregation.p50}ms, p95: ${results.workloads.aggregation.p95}ms\n`);

  // ─── 11. Mixed Workload ──────────────────────────────────────
  results.workloads.mixed = {};
  for (const concurrency of BENCHMARK.CONCURRENCY_LEVELS) {
    console.log(`[${dbName}] Running mixed workload (concurrency=${concurrency})...`);
    const mixedDurations = [];
    const totalOps = BENCHMARK.MEASURED_ITERATIONS;
    const opsPerClient = Math.ceil(totalOps / concurrency);

    const clientWork = async () => {
      const clientDurations = [];
      for (let i = 0; i < opsPerClient; i++) {
        const isRead = Math.random() * 100 < BENCHMARK.MIXED_READ_PERCENT;
        if (isRead) {
          const id = sampleIds[Math.floor(Math.random() * sampleIds.length)];
          const { durationMs } = await timeExecution(() => adapter.pointLookup(id));
          clientDurations.push(durationMs);
        } else {
          const newNode = {
            id: 1_000_000 + Math.floor(Math.random() * 1_000_000),
            name: `mixed_user_${Date.now()}`,
            country: sampleCountries[Math.floor(Math.random() * sampleCountries.length)],
            age: 18 + Math.floor(Math.random() * 48),
          };
          const { durationMs } = await timeExecution(() => adapter.writeNode(newNode));
          clientDurations.push(durationMs);
        }
      }
      return clientDurations;
    };

    const { durationMs: totalMixedMs } = await timeExecution(async () => {
      const clients = Array.from({ length: concurrency }, () => clientWork());
      const allDurations = await Promise.all(clients);
      for (const d of allDurations) mixedDurations.push(...d);
    });

    const qps = computeQPS(mixedDurations);
    results.workloads.mixed[`c${concurrency}`] = {
      concurrency,
      readPercent: BENCHMARK.MIXED_READ_PERCENT,
      writePercent: BENCHMARK.MIXED_WRITE_PERCENT,
      totalOps: mixedDurations.length,
      totalMs: Math.round(totalMixedMs),
      qps,
      latency: computeMetrics(mixedDurations),
    };
    console.log(`[${dbName}] ✅ Mixed (c=${concurrency}) — QPS: ${qps}, p50: ${results.workloads.mixed[`c${concurrency}`].latency.p50}ms`);
  }
  console.log();

  // ─── 12. Close ───────────────────────────────────────────────
  await adapter.close();
  console.log(`[${dbName}] ✅ Connection closed`);

  // ─── 13. Save raw results ────────────────────────────────────
  fs.mkdirSync(RESULTS.RAW_DIR, { recursive: true });
  const outputPath = path.join(RESULTS.RAW_DIR, `${dbName.toLowerCase().replace(/\s+/g, "-")}.json`);
  fs.writeFileSync(outputPath, JSON.stringify(results, null, 2), "utf-8");
  console.log(`[${dbName}] 📄 Results saved to ${outputPath}\n`);

  return results;
}
