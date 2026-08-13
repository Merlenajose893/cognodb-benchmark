import fs from "fs";
import path from "path";
import zlib from "zlib";
import readline from "readline";
import { fileURLToPath } from "url";

// ─── Configuration ───────────────────────────────────────────────────
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

const INPUT_PATH = path.resolve(ROOT_DIR, "data/raw/soc-pokec-relationships.txt.gz");
const OUTPUT_NODES = path.resolve(ROOT_DIR, "data/processed/nodes.csv");
const OUTPUT_EDGES = path.resolve(ROOT_DIR, "data/processed/edges.csv");

const MAX_EDGES = 200_000;
const COUNTRIES = ["India", "USA", "Germany", "UK", "Brazil", "Japan", "France", "Australia"];

// Fixed seed for reproducibility (simple deterministic PRNG)
let seed = 42;
function seededRandom() {
  seed = (seed * 1664525 + 1013904223) & 0x7fffffff;
  return seed / 0x7fffffff;
}

function randomCountry() {
  return COUNTRIES[Math.floor(seededRandom() * COUNTRIES.length)];
}

function randomAge() {
  return 18 + Math.floor(seededRandom() * 48); // 18–65
}

// ─── Main ────────────────────────────────────────────────────────────
async function preparePokec() {
  console.log("╔══════════════════════════════════════════════╗");
  console.log("║   Pokec Dataset Preparation                 ║");
  console.log("╚══════════════════════════════════════════════╝\n");

  // 1. Verify input exists
  if (!fs.existsSync(INPUT_PATH)) {
    console.error(`❌ Input dataset not found: ${INPUT_PATH}`);
    console.error("   Download from: https://snap.stanford.edu/data/soc-pokec.html");
    process.exit(1);
  }

  console.log(`📂 Input:  ${INPUT_PATH}`);
  console.log(`📄 Output: ${OUTPUT_NODES}`);
  console.log(`📄 Output: ${OUTPUT_EDGES}`);
  console.log(`🔢 Max edges: ${MAX_EDGES.toLocaleString()}\n`);

  // 2. Create output directory
  fs.mkdirSync(path.dirname(OUTPUT_NODES), { recursive: true });

  // 3. Read gzipped edge list + collect first MAX_EDGES edges
  console.log("⏳ Reading and subsampling edges...");
  const startTime = Date.now();

  const edges = [];
  const nodeIds = new Set();

  const inputStream = fs.createReadStream(INPUT_PATH).pipe(zlib.createGunzip());
  const rl = readline.createInterface({ input: inputStream, crlfDelay: Infinity });

  let lineCount = 0;
  let skippedComments = 0;

  for await (const line of rl) {
    // Skip comment lines (start with #)
    if (line.startsWith("#")) {
      skippedComments++;
      continue;
    }

    const trimmed = line.trim();
    if (!trimmed) continue;

    // Parse: source<TAB>target
    const parts = trimmed.split(/\s+/);
    if (parts.length < 2) continue;

    const source = parseInt(parts[0], 10);
    const target = parseInt(parts[1], 10);

    if (isNaN(source) || isNaN(target)) continue;

    // Skip self-loops
    if (source === target) continue;

    edges.push({ source, target });
    nodeIds.add(source);
    nodeIds.add(target);

    lineCount++;
    if (lineCount >= MAX_EDGES) break;

    // Progress every 50k lines
    if (lineCount % 50_000 === 0) {
      console.log(`   ...processed ${lineCount.toLocaleString()} edges, ${nodeIds.size.toLocaleString()} unique nodes`);
    }
  }

  // Destroy the stream to stop reading (we only need MAX_EDGES)
  inputStream.destroy();

  const readTime = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`✅ Read ${edges.length.toLocaleString()} edges in ${readTime}s`);
  console.log(`   Skipped ${skippedComments} comment lines`);
  console.log(`   Unique nodes: ${nodeIds.size.toLocaleString()}\n`);

  // 4. Generate synthetic node properties
  console.log("⏳ Generating node properties...");
  const nodes = [];
  const countryCounts = {};

  for (const id of nodeIds) {
    const country = randomCountry();
    const age = randomAge();

    nodes.push({
      id,
      name: `user_${id}`,
      country,
      age,
    });

    countryCounts[country] = (countryCounts[country] || 0) + 1;
  }

  console.log("✅ Node properties generated\n");

  // 5. Write nodes.csv
  console.log("⏳ Writing nodes.csv...");
  const nodesHeader = "id,name,country,age\n";
  const nodesData = nodes
    .map((n) => `${n.id},${n.name},${n.country},${n.age}`)
    .join("\n");

  fs.writeFileSync(OUTPUT_NODES, nodesHeader + nodesData + "\n", "utf-8");
  const nodesFileSize = (fs.statSync(OUTPUT_NODES).size / 1024 / 1024).toFixed(2);
  console.log(`✅ nodes.csv written (${nodesFileSize} MB)\n`);

  // 6. Write edges.csv
  console.log("⏳ Writing edges.csv...");
  const edgesHeader = "source,target\n";
  const edgesData = edges
    .map((e) => `${e.source},${e.target}`)
    .join("\n");

  fs.writeFileSync(OUTPUT_EDGES, edgesHeader + edgesData + "\n", "utf-8");
  const edgesFileSize = (fs.statSync(OUTPUT_EDGES).size / 1024 / 1024).toFixed(2);
  console.log(`✅ edges.csv written (${edgesFileSize} MB)\n`);

  // 7. Summary
  const totalTime = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log("╔══════════════════════════════════════════════╗");
  console.log("║   Dataset Summary                           ║");
  console.log("╠══════════════════════════════════════════════╣");
  console.log(`║  Nodes:         ${String(nodes.length).padStart(10)}              ║`);
  console.log(`║  Edges:         ${String(edges.length).padStart(10)}              ║`);
  console.log(`║  Total time:    ${String(totalTime + "s").padStart(10)}              ║`);
  console.log("╠══════════════════════════════════════════════╣");
  console.log("║  Country Distribution:                      ║");
  for (const [country, count] of Object.entries(countryCounts).sort((a, b) => b[1] - a[1])) {
    const pct = ((count / nodes.length) * 100).toFixed(1);
    console.log(`║    ${country.padEnd(12)} ${String(count).padStart(7)}  (${pct}%)${" ".repeat(13 - pct.length)}║`);
  }
  console.log("╚══════════════════════════════════════════════╝");
}

preparePokec().catch((err) => {
  console.error("❌ Dataset preparation failed:", err);
  process.exit(1);
});