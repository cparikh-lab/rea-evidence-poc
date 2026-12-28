import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { EvidenceV2 } from "./schema.js";

export interface BenchmarkDataset {
  lab: string;
  title: string;
  apps: unknown[];
  evidence: EvidenceV2[];
  ablation: Record<string, unknown>;
}

const here = dirname(fileURLToPath(import.meta.url));

export function benchmarksPath(): string {
  return resolve(here, "../data/benchmarks.json");
}

export function loadBenchmarks(): BenchmarkDataset {
  return JSON.parse(readFileSync(benchmarksPath(), "utf8")) as BenchmarkDataset;
}
