import assert from "node:assert/strict";
import { test } from "node:test";
import { validateEvidenceV2 } from "../src/schema.js";

const valid = {
  schema: "rea.evidence.v2",
  id: "tg-ev-003",
  target: {
    kind: "elf",
    name: "libtmessages.49.so",
    bytes: 24124632,
    sha256: "aea96bd8cbd9149009215cace1f98665e52b7d46967ca2e1a29e57967a241520",
  },
  provider: {
    name: "rea-evidence-poc",
    version: "0.1.0",
    method: "static-structural",
  },
  digest: {
    algorithm: "sha256",
    value: "aea96bd8cbd9149009215cace1f98665e52b7d46967ca2e1a29e57967a241520",
  },
  confidence: 0.99,
  observations: [
    {
      id: "jni-exports",
      layer: "jni",
      claim: "Java_* export count",
      value: 435,
    },
  ],
  limitations: ["Static structural inspection only."],
};

test("accepts a complete Evidence v2 record", () => {
  const result = validateEvidenceV2(valid);
  assert.equal(result.ok, true);
  assert.equal(result.issues.length, 0);
});

test("rejects a record missing limitations", () => {
  const { limitations: _limitations, ...rest } = valid;
  const result = validateEvidenceV2(rest);
  assert.equal(result.ok, false);
  assert.equal(result.issues.some((issue) => issue.path === "limitations"), true);
});

test("rejects a record with empty observations", () => {
  const result = validateEvidenceV2({ ...valid, observations: [] });
  assert.equal(result.ok, false);
});

test("rejects a malformed digest", () => {
  const result = validateEvidenceV2({
    ...valid,
    digest: { algorithm: "sha256", value: "not-a-hash" },
  });
  assert.equal(result.ok, false);
});

test("rejects confidence outside 0..1", () => {
  const result = validateEvidenceV2({ ...valid, confidence: 1.2 });
  assert.equal(result.ok, false);
});
