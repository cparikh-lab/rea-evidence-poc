#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { canonicalJson, prettyJson } from "./canonical.js";
import { inspectBytes } from "./inspect.js";
import { validateEvidenceV2 } from "./schema.js";
import { loadBenchmarks } from "./benchmarks.js";

function usage(): never {
  process.stderr.write(
    [
      "rea-evidence: static APK, DEX, and ELF64 structural inspection",
      "",
      "Usage:",
      "  rea-evidence inspect <file> [--pretty]",
      "  rea-evidence ab-report [--pretty]",
      "  rea-evidence validate <evidence.json>",
      "",
    ].join("\n"),
  );
  process.exit(2);
}

function emit(value: unknown, pretty: boolean): void {
  process.stdout.write(pretty ? prettyJson(value) : `${canonicalJson(value)}\n`);
}

function main(argv: string[]): void {
  const pretty = argv.includes("--pretty");
  const args = argv.filter((arg) => arg !== "--pretty");
  const cmd = args[0];
  if (!cmd) usage();

  if (cmd === "inspect") {
    const file = args[1];
    if (!file) usage();
    const path = resolve(file);
    const buf = readFileSync(path);
    emit(inspectBytes(buf, path), pretty);
    return;
  }

  if (cmd === "ab-report") {
    emit(loadBenchmarks().ablation, pretty);
    return;
  }

  if (cmd === "validate") {
    const file = args[1];
    if (!file) usage();
    const parsed: unknown = JSON.parse(readFileSync(resolve(file), "utf8"));
    const records = Array.isArray(parsed) ? parsed : [parsed];
    const results = records.map((record, index) => {
      const result = validateEvidenceV2(record);
      return { index, ok: result.ok, issues: result.issues };
    });
    const ok = results.every((result) => result.ok);
    emit({ ok, results }, pretty);
    process.exit(ok ? 0 : 1);
  }

  usage();
}

main(process.argv.slice(2));
