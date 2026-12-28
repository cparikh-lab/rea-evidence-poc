import assert from "node:assert/strict";
import { test } from "node:test";
import { parseDex } from "../src/dex.js";
import { inspectDex } from "../src/inspect.js";
import { validateEvidenceV2 } from "../src/schema.js";
import { buildDex } from "./fixtures.js";

test("parses DEX 035 and DEX 039 headers", () => {
  const dex035 = parseDex(buildDex({ version: "035", classDefs: 1200, methodIds: 3400, fieldIds: 2100 }));
  assert.equal(dex035.header.version, "035");
  assert.equal(dex035.header.classDefsSize, 1200);
  assert.equal(dex035.header.methodIdsSize, 3400);
  assert.equal(dex035.warnings.length, 0);

  const dex039 = parseDex(buildDex({ version: "039", classDefs: 27707, methodIds: 102866 }));
  assert.equal(dex039.header.version, "039");
  assert.equal(dex039.header.magic, "dex\\n039");
});

test("warns when field_ids hits the 16-bit 65535 ceiling", () => {
  const report = parseDex(buildDex({ fieldIds: 65535, methodIds: 1000 }));
  assert.equal(report.warnings.length, 1);
  assert.equal(report.warnings[0]?.table, "field_ids");
  assert.equal(report.warnings[0]?.severity, "hit");
  assert.equal(report.warnings[0]?.remaining, 0);
});

test("warns when a single DEX method_ids table exceeds the 16-bit ceiling", () => {
  const report = parseDex(buildDex({ methodIds: 148180, fieldIds: 126275 }));
  assert.equal(report.warnings.some((item) => item.table === "method_ids" && item.severity === "hit"), true);
  assert.equal(report.warnings.some((item) => item.table === "field_ids" && item.severity === "hit"), true);
});

test("warns when method_ids sits 3 below the 16-bit ceiling", () => {
  const report = parseDex(buildDex({ methodIds: 65532 }));
  assert.equal(report.warnings.length, 1);
  assert.equal(report.warnings[0]?.table, "method_ids");
  assert.equal(report.warnings[0]?.size, 65532);
  assert.equal(report.warnings[0]?.remaining, 3);
  assert.equal(report.warnings[0]?.severity, "near");
});

test("rejects a buffer without DEX magic", () => {
  assert.throws(() => parseDex(new Uint8Array(0x70)), /missing DEX magic/);
});

test("DEX inspect emits valid Evidence v2", () => {
  const evidence = inspectDex(buildDex({ version: "039" }), "classes.dex");
  assert.equal(validateEvidenceV2(evidence).ok, true);
});
