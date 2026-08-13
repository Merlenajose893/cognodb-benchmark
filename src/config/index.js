import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "../..");

// ─── Benchmark Settings ──────────────────────────────────────────────
export const BENCHMARK = {
  /** Number of warm-up iterations (discarded from measurements) */
  WARMUP_ITERATIONS: 10,

  /** Number of measured iterations per workload */
  MEASURED_ITERATIONS: 100,

  /** Concurrency levels for mixed workload */
  CONCURRENCY_LEVELS: [1, 10, 40],

  /** Read/write ratio for mixed workload */
  MIXED_READ_PERCENT: 70,
  MIXED_WRITE_PERCENT: 30,

  /** Batch size for bulk loading */
  LOAD_BATCH_SIZE: 1000,

  /** Number of random start nodes for traversal tests */
  TRAVERSAL_SAMPLE_SIZE: 50,

  /** Hop levels for traversal */
  TRAVERSAL_HOPS: [1, 2, 3],
};

// ─── Dataset Paths ───────────────────────────────────────────────────
export const DATASET = {
  RAW_EDGES: path.join(ROOT_DIR, "data/raw/soc-pokec-relationships.txt.gz"),
  PROCESSED_NODES: path.join(ROOT_DIR, "data/processed/nodes.csv"),
  PROCESSED_EDGES: path.join(ROOT_DIR, "data/processed/edges.csv"),

  /** Maximum edges to extract from the full dataset */
  MAX_EDGES: 200_000,
};

// ─── Results Paths ───────────────────────────────────────────────────
export const RESULTS = {
  RAW_DIR: path.join(ROOT_DIR, "results/raw"),
  COMPUTED_DIR: path.join(ROOT_DIR, "results/computed"),
  CHARTS_DIR: path.join(ROOT_DIR, "results/charts"),
  COMPARISON_FILE: path.join(ROOT_DIR, "results/comparison.json"),
};

// ─── Database Configurations ─────────────────────────────────────────
export const DATABASES = {
  cognodb: {
    name: "CognoDB",
    type: "cloud",
    protocol: "bolt",
    uri: process.env.COGNODB_URI || "",
    username: process.env.COGNODB_USERNAME || "",
    password: process.env.COGNODB_PASSWORD || "",
  },

  neo4j: {
    name: "Neo4j AuraDB",
    type: "cloud",
    protocol: "bolt",
    uri: process.env.NEO4J_URI || "",
    username: process.env.NEO4J_USERNAME || "neo4j",
    password: process.env.NEO4J_PASSWORD || "",
  },

  memgraph: {
    name: "Memgraph",
    type: "docker-local",
    protocol: "bolt",
    uri: process.env.MEMGRAPH_URI || "bolt://localhost:7688",
    username: process.env.MEMGRAPH_USERNAME || "",
    password: process.env.MEMGRAPH_PASSWORD || "",
  },

  falkordb: {
    name: "FalkorDB",
    type: "docker-local",
    protocol: "redis",
    host: process.env.FALKORDB_HOST || "localhost",
    port: parseInt(process.env.FALKORDB_PORT || "6379", 10),
    username: process.env.FALKORDB_USERNAME || "",
    password: process.env.FALKORDB_PASSWORD || "",
  },

  surrealdb: {
    name: "SurrealDB",
    type: "docker-local",
    protocol: "http",
    url: process.env.SURREALDB_URL || "http://localhost:8000",
    namespace: process.env.SURREALDB_NAMESPACE || "benchmark",
    database: process.env.SURREALDB_DATABASE || "pokec",
    username: process.env.SURREALDB_USERNAME || "root",
    password: process.env.SURREALDB_PASSWORD || "root",
  },
};

// ─── Countries for Synthetic Node Properties ─────────────────────────
export const COUNTRIES = [
  "India",
  "USA",
  "Germany",
  "UK",
  "Brazil",
  "Japan",
  "France",
  "Australia",
];
