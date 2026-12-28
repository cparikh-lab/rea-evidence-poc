import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { inspectElf } from "../src/inspect.js";
import { canonicalJson } from "../src/canonical.js";
import { buildElf64 } from "./fixtures.js";

test("inspect CLI emits deterministic compact Evidence v2 JSON", () => {
  const dir = mkdtempSync(join(tmpdir(), "rea-evidence-"));
  const file = join(dir, "libfixture.so");
  writeFileSync(file, buildElf64());
  const run = spawnSync("npx", ["tsx", "src/cli.ts", "inspect", file], {
    encoding: "utf8",
    cwd: process.cwd(),
  });
  assert.equal(run.status, 0, run.stderr);
  const parsed = JSON.parse(run.stdout);
  assert.equal(parsed.schema, "rea.evidence.v2");
  assert.equal(run.stdout.includes("\n  "), false);
  const again = spawnSync("npx", ["tsx", "src/cli.ts", "inspect", file], {
    encoding: "utf8",
    cwd: process.cwd(),
  });
  assert.equal(again.stdout, run.stdout);
});

test("validate CLI accepts a well-formed record", () => {
  const dir = mkdtempSync(join(tmpdir(), "rea-evidence-"));
  const file = join(dir, "evidence.json");
  writeFileSync(file, canonicalJson(inspectElf(buildElf64(), "libfixture.so")));
  const run = spawnSync("npx", ["tsx", "src/cli.ts", "validate", file], {
    encoding: "utf8",
    cwd: process.cwd(),
  });
  assert.equal(run.status, 0, run.stderr);
  const parsed = JSON.parse(run.stdout);
  assert.equal(parsed.ok, true);
});

test("ab-report CLI emits the verified ablation totals", () => {
  const run = spawnSync("npx", ["tsx", "src/cli.ts", "ab-report"], {
    encoding: "utf8",
    cwd: process.cwd(),
  });
  assert.equal(run.status, 0, run.stderr);
  const parsed = JSON.parse(run.stdout);
  assert.equal(parsed.rawCliBytes, 24471115);
  assert.equal(parsed.evidenceV2Bytes, 28276);
  assert.equal(parsed.expertCliBytes, 12834);
  assert.equal(parsed.singleQuery.bytes, 269);
});
